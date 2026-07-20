import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth.ts';
import {
  getLibraryItems,
  addLibraryItem,
  deleteLibraryItem,
  updateReadingProgress,
} from '../db/queries.ts';

const router = Router();

// Retrieve user's saved library items
router.get('/library', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'User registration not found' });
    }
    const items = await getLibraryItems(req.dbUser.id);
    res.json({ items });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Import an item into the library
router.post('/library', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'User registration not found' });
    }
    const { driveFileId, title, author, mimeType, fileSize, category, coverUrl } = req.body;
    if (!driveFileId || !title) {
      return res.status(400).json({ error: 'Missing driveFileId or title' });
    }

    const item = await addLibraryItem(req.dbUser.id, {
      driveFileId,
      title,
      author,
      mimeType,
      fileSize,
      category,
      coverUrl,
    });

    res.status(201).json({ item });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Delete an item from the library
router.delete('/library/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'User registration not found' });
    }
    const itemId = Number(req.params.id);
    if (isNaN(itemId)) {
      return res.status(400).json({ error: 'Invalid library item ID' });
    }

    const deleted = await deleteLibraryItem(req.dbUser.id, itemId);
    if (!deleted) {
      return res.status(404).json({ error: 'Library item not found' });
    }

    res.json({ success: true, deleted });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update or insert reading progress
router.post('/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'User registration not found' });
    }
    const { itemId, currentPage, totalPages, percentComplete, bookmarks } = req.body;
    if (!itemId || currentPage === undefined) {
      return res.status(400).json({ error: 'Missing itemId or currentPage' });
    }

    const progress = await updateReadingProgress(req.dbUser.id, Number(itemId), {
      currentPage: String(currentPage),
      totalPages: totalPages ? Number(totalPages) : undefined,
      percentComplete: percentComplete !== undefined ? Number(percentComplete) : undefined,
      bookmarks: bookmarks ? String(bookmarks) : undefined,
    });

    res.json({ progress });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Proxied Google Drive: list user's files
router.get('/drive/files', requireAuth, async (req: AuthRequest, res) => {
  try {
    const driveToken = req.headers['x-google-drive-token'] as string;
    if (!driveToken) {
      return res.status(400).json({ error: 'Missing Google Drive Access Token in headers' });
    }

    const search = req.query.search as string;
    const pageToken = req.query.pageToken as string;

    // Filter to ebooks and magazines (usually PDFs and EPUBs)
    let q = "(mimeType = 'application/pdf' or mimeType = 'application/epub+zip' or name contains '.epub') and trashed = false";
    if (search) {
      // Escape single quotes in search query
      const safeSearch = search.replace(/'/g, "\\'");
      q += ` and name contains '${safeSearch}'`;
    }

    const driveUrl = new URL('https://www.googleapis.com/drive/v3/files');
    driveUrl.searchParams.append('q', q);
    driveUrl.searchParams.append('fields', 'nextPageToken, files(id, name, mimeType, size, thumbnailLink, createdTime)');
    driveUrl.searchParams.append('pageSize', '24');
    if (pageToken) {
      driveUrl.searchParams.append('pageToken', pageToken);
    }

    const driveResponse = await fetch(driveUrl.toString(), {
      headers: {
        Authorization: `Bearer ${driveToken}`,
      },
    });

    if (!driveResponse.ok) {
      const errorText = await driveResponse.text();
      console.error('Google Drive API error:', errorText);
      return res.status(driveResponse.status).json({
        error: 'Failed to fetch from Google Drive API',
        details: errorText,
      });
    }

    const data = await driveResponse.json();
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Proxied Google Drive: fetch a file's content (stream or pipe back to client)
router.get('/drive/file/:fileId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { fileId } = req.params;
    const driveToken = req.headers['x-google-drive-token'] as string;
    if (!driveToken) {
      return res.status(400).json({ error: 'Missing Google Drive Access Token in headers' });
    }

    // First fetch metadata to get mimeType and size
    const metaResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=name,mimeType,size`, {
      headers: {
        Authorization: `Bearer ${driveToken}`,
      },
    });

    if (!metaResponse.ok) {
      return res.status(metaResponse.status).json({ error: 'Failed to retrieve file metadata from Google Drive' });
    }

    const meta = await metaResponse.json();
    const contentType = meta.mimeType || 'application/octet-stream';

    // Fetch the actual file contents (media format)
    const mediaResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: {
        Authorization: `Bearer ${driveToken}`,
      },
    });

    if (!mediaResponse.ok) {
      return res.status(mediaResponse.status).json({ error: 'Failed to download file from Google Drive' });
    }

    // Set proper response headers
    res.setHeader('Content-Type', contentType);
    if (meta.size) {
      res.setHeader('Content-Length', meta.size);
    }
    // Block standard browser downloading prompt and inline it
    res.setHeader('Content-Disposition', 'inline');
    // Set caching to private, 1 hour to optimize performance while respecting privacy
    res.setHeader('Cache-Control', 'private, max-age=3600');

    // Pipe the response body to Express response stream
    if (mediaResponse.body) {
      const reader = mediaResponse.body.getReader();
      const stream = new ReadableStream({
        async start(controller) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
          }
          controller.close();
        }
      });

      // Convert Web Stream to Node readable stream and pipe to res,
      // or write chunks directly from the reader loop. Let's write directly to avoid complex conversions:
      const writer = res;
      const writeChunks = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              writer.end();
              break;
            }
            writer.write(Buffer.from(value));
          }
        } catch (streamError) {
          console.error('Error streaming file from Drive:', streamError);
          if (!res.headersSent) {
            res.status(500).end();
          }
        }
      };
      await writeChunks();
    } else {
      res.status(500).json({ error: 'File stream is empty' });
    }
  } catch (error: any) {
    console.error('Proxy file stream failure:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    }
  }
});

export default router;
