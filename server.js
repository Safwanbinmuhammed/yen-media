require('dotenv').config();
const express = require('express');
const cors = require('cors');
const googleDriveManager = require('./googleDriveManager');
const cacheManager = require('./cacheManager');

const app = express();
const PORT = process.env.PORT || 3001;

// ==================== MIDDLEWARE ====================
const allowedOrigins = process.env.FRONTEND_URL 
  ? [process.env.FRONTEND_URL]
  : ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:5174'];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// ==================== INITIALIZE GOOGLE DRIVE ON STARTUP ====================
let driveInitialized = false;

const initializeDrive = async () => {
  try {
    await googleDriveManager.initialize();
    driveInitialized = true;
  } catch (error) {
    console.error('Failed to initialize Google Drive on startup');
    process.exit(1);
  }
};

// ==================== ROUTES ====================

/**
 * Health Check Endpoint
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    driveConnected: driveInitialized,
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /api/files
 * Fetches all files and folders from Google Drive folder with caching
 * 
 * Query Parameters:
 *  - folderId (optional): Specific folder to browse (defaults to DRIVE_FOLDER_ID)
 *  - skipCache (boolean): Force refresh from Google Drive, ignoring cache
 */
app.get('/api/files', async (req, res) => {
  try {
    if (!driveInitialized) {
      return res.status(503).json({
        error: 'Google Drive service not ready',
      });
    }

    const folderId = req.query.folderId || process.env.DRIVE_FOLDER_ID;
    
    // Check if folder ID is configured
    if (!folderId || folderId.includes('YOUR_FOLDER_ID') || folderId === '') {
      return res.status(400).json({
        error: 'DRIVE_FOLDER_ID not configured',
        message: 'Please set your Google Drive folder ID in the .env file',
        help: 'Get your folder ID from the URL: https://drive.google.com/drive/folders/YOUR_FOLDER_ID',
      });
    }

    const skipCache = req.query.skipCache === 'true';
    const cacheKey = `files_${folderId}`;

    // Check cache if not forced to skip
    if (!skipCache) {
      const cachedFiles = cacheManager.get(cacheKey);
      if (cachedFiles) {
        console.log('✓ Returning files from cache');
        return res.json({
          files: cachedFiles,
          source: 'cache',
          timestamp: new Date().toISOString(),
        });
      }
    }

    // Fetch from Google Drive
    console.log(`Fetching all files from folder ${folderId}...`);
    const files = await googleDriveManager.getAllFilesAndFolders(folderId);

    // Cache the results
    cacheManager.set(cacheKey, files);
    console.log(`✓ Cached ${files.length} files/folders`);

    res.json({
      files,
      source: 'google-drive',
      timestamp: new Date().toISOString(),
      count: files.length,
    });
  } catch (error) {
    console.error('Error in /api/files:', error.message);
    res.status(500).json({
      error: 'Failed to fetch files',
      message: error.message,
    });
  }
});

/**
 * GET /api/photos
 * Fetches photos from Google Drive folder with caching
 * 
 * Query Parameters:
 *  - skipCache (boolean): Force refresh from Google Drive, ignoring cache
 */
app.get('/api/photos', async (req, res) => {
  try {
    if (!driveInitialized) {
      return res.status(503).json({
        error: 'Google Drive service not ready',
      });
    }

    const folderId = process.env.DRIVE_FOLDER_ID;
    
    // Check if folder ID is configured
    if (!folderId || folderId.includes('YOUR_FOLDER_ID') || folderId === '') {
      return res.status(400).json({
        error: 'DRIVE_FOLDER_ID not configured',
        message: 'Please set your Google Drive folder ID in the .env file',
        help: 'Get your folder ID from the URL: https://drive.google.com/drive/folders/YOUR_FOLDER_ID',
      });
    }

    const skipCache = req.query.skipCache === 'true';
    const cacheKey = `photos_${folderId}`;

    // Check cache if not forced to skip
    if (!skipCache) {
      const cachedPhotos = cacheManager.get(cacheKey);
      if (cachedPhotos) {
        console.log('✓ Returning photos from cache');
        return res.json({
          photos: cachedPhotos,
          source: 'cache',
          timestamp: new Date().toISOString(),
        });
      }
    }

    // Fetch from Google Drive
    console.log('Fetching photos from Google Drive...');
    const photos = await googleDriveManager.getImagesFromFolder(folderId);

    // Cache the results
    cacheManager.set(cacheKey, photos);
    console.log(`✓ Cached ${photos.length} photos`);

    res.json({
      photos,
      source: 'google-drive',
      timestamp: new Date().toISOString(),
      count: photos.length,
    });
  } catch (error) {
    console.error('Error in /api/photos:', error.message);
    res.status(500).json({
      error: 'Failed to fetch photos',
      message: error.message,
    });
  }
});

/**
 * GET /api/photos/search
 * Search for photos by name
 */
app.get('/api/photos/search', async (req, res) => {
  try {
    if (!driveInitialized) {
      return res.status(503).json({
        error: 'Google Drive service not ready',
      });
    }

    const { q } = req.query;
    if (!q) {
      return res.status(400).json({
        error: 'Search query parameter "q" is required',
      });
    }

    const folderId = process.env.DRIVE_FOLDER_ID;
    const results = await googleDriveManager.searchFiles(folderId, q);

    res.json({
      query: q,
      results,
      count: results.length,
    });
  } catch (error) {
    console.error('Error in /api/photos/search:', error.message);
    res.status(500).json({
      error: 'Search failed',
      message: error.message,
    });
  }
});

/**
 * GET /api/photos/:fileId/download
 * Download a photo file from Google Drive with full quality and original size
 * Streams the file directly from Google Drive to the client
 */
app.get('/api/photos/:fileId/download', async (req, res) => {
  try {
    const { fileId } = req.params;
    
    if (!fileId) {
      return res.status(400).json({
        error: 'File ID is required',
      });
    }

    if (!driveInitialized) {
      return res.status(503).json({
        error: 'Google Drive service not ready',
      });
    }

    // Download file from Google Drive
    const fileData = await googleDriveManager.downloadFile(fileId);

    // Set headers for download
    res.setHeader('Content-Type', fileData.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileData.fileName}"`);
    res.setHeader('Content-Length', fileData.size);
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    // Pipe the stream directly to the response
    fileData.stream.pipe(res);

    // Handle stream errors
    fileData.stream.on('error', (error) => {
      console.error('Stream error:', error.message);
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Download failed',
          message: error.message,
        });
      }
    });

    res.on('finish', () => {
      console.log(`✓ Downloaded: ${fileData.fileName} (${fileData.size} bytes)`);
    });
  } catch (error) {
    console.error('Error in /api/photos/:fileId/download:', error.message);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Download failed',
        message: error.message,
      });
    }
  }
});

/**
 * POST /api/cache/clear
 * Clear all cached data (useful for testing)
 */
app.post('/api/cache/clear', (req, res) => {
  try {
    cacheManager.flush();
    console.log('✓ Cache cleared');
    res.json({
      message: 'Cache cleared successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to clear cache',
      message: error.message,
    });
  }
});

/**
 * GET /api/cache/stats
 * Get cache statistics
 */
app.get('/api/cache/stats', (req, res) => {
  const stats = cacheManager.getStats();
  res.json({
    cacheStats: stats,
    timestamp: new Date().toISOString(),
  });
});

// ==================== ERROR HANDLING ====================
app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.path,
  });
});

// ==================== START SERVER ====================
const startServer = async () => {
  console.log('🚀 Starting Google Drive CMS Backend...\n');

  // Initialize Google Drive
  await initializeDrive();

  // Start Express server
  app.listen(PORT, () => {
    console.log(`\n✓ Server running at http://localhost:${PORT}`);
    console.log(`✓ CORS enabled for: ${process.env.FRONTEND_URL || 'http://localhost:3000'}`);
    console.log('\n📁 Configured Folder ID:', process.env.DRIVE_FOLDER_ID || 'NOT SET');
    console.log('\n📋 Available Endpoints:');
    console.log('   GET  /api/health');
    console.log('   GET  /api/photos?skipCache=false');
    console.log('   GET  /api/photos/search?q=term');
    console.log('   POST /api/cache/clear');
    console.log('   GET  /api/cache/stats\n');
  });
};

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

module.exports = app;
