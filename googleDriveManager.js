const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');

class GoogleDriveManager {
  constructor() {
    this.drive = null;
    this.initialized = false;
  }

  /**
   * Initialize Google Drive API with Service Account credentials
   */
  async initialize() {
    try {
      const serviceAccountPath = process.env.SERVICE_ACCOUNT_PATH || './service-account-key.json';
      
      if (!fs.existsSync(serviceAccountPath)) {
        throw new Error(`Service account key file not found at: ${serviceAccountPath}`);
      }

      const credentials = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

      const auth = new google.auth.GoogleAuth({
        credentials,
        scopes: ['https://www.googleapis.com/auth/drive.readonly'],
      });

      this.drive = google.drive({ version: 'v3', auth });
      this.initialized = true;
      console.log('✓ Google Drive API initialized successfully');
    } catch (error) {
      console.error('✗ Failed to initialize Google Drive API:', error.message);
      throw error;
    }
  }

  /**
   * Fetch all files and folders from a specific folder in Google Drive
   * @param {string} folderId - The Google Drive folder ID
   * @returns {Promise<Array>} Array of file and folder objects
   */
  async getAllFilesAndFolders(folderId) {
    if (!this.initialized) {
      throw new Error('Google Drive API not initialized. Call initialize() first.');
    }

    try {
      const query = `'${folderId}' in parents and trashed=false`;

      const response = await this.drive.files.list({
        q: query,
        spaces: 'drive',
        fields: 'files(id, name, mimeType, createdTime, modifiedTime, size, webContentLink)',
        pageSize: 1000,
        orderBy: 'folder desc, name asc',
      });

      const files = response.data.files || [];

      // Process and enhance file data
      return files.map((file) => {
        const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
        const isImage = file.mimeType.startsWith('image/');

        return {
          id: file.id,
          name: file.name,
          mimeType: file.mimeType,
          isFolder,
          isImage,
          createdTime: file.createdTime,
          modifiedTime: file.modifiedTime,
          size: file.size || 0,
          // For images, generate thumbnail
          ...(isImage && {
            thumbnailUrl: `https://drive.google.com/thumbnail?id=${file.id}&sz=w1000`,
            webViewLink: `https://drive.google.com/file/d/${file.id}/view`,
            downloadLink: `http://localhost:3001/api/files/${file.id}/download`,
          }),
          // For folders
          ...(isFolder && {
            folderLink: `/folder/${file.id}`,
          }),
        };
      });
    } catch (error) {
      console.error('✗ Error fetching files from Google Drive:', error.message);
      throw error;
    }
  }

  /**
   * Fetch all image files from a specific folder in Google Drive
   * @param {string} folderId - The Google Drive folder ID
   * @returns {Promise<Array>} Array of image file objects
   */
  async getImagesFromFolder(folderId) {
    if (!this.initialized) {
      throw new Error('Google Drive API not initialized. Call initialize() first.');
    }

    try {
      const query = `'${folderId}' in parents and trashed=false and (mimeType='image/jpeg' or mimeType='image/png' or mimeType='image/webp' or mimeType='image/gif')`;

      const response = await this.drive.files.list({
        q: query,
        spaces: 'drive',
        fields: 'files(id, name, mimeType, createdTime, modifiedTime, webContentLink)',
        pageSize: 100,
      });

      const files = response.data.files || [];

      // Process and enhance file data with thumbnail URLs
      return files.map((file) => ({
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        createdTime: file.createdTime,
        modifiedTime: file.modifiedTime,
        // Generate high-quality thumbnail URL (1000px)
        thumbnailUrl: `https://drive.google.com/thumbnail?id=${file.id}&sz=w1000`,
        // Direct link for viewing in browser
        webViewLink: `https://drive.google.com/file/d/${file.id}/view`,
        // Direct download link
        downloadLink: `https://drive.google.com/uc?export=download&id=${file.id}`,
      }));
    } catch (error) {
      console.error('✗ Error fetching images from Google Drive:', error.message);
      throw error;
    }
  }

  /**
   * Search for files by name
   * @param {string} folderId - The Google Drive folder ID
   * @param {string} searchTerm - Search query
   * @returns {Promise<Array>} Array of matching files
   */
  async searchFiles(folderId, searchTerm) {
    if (!this.initialized) {
      throw new Error('Google Drive API not initialized. Call initialize() first.');
    }

    try {
      const query = `'${folderId}' in parents and trashed=false and name contains '${searchTerm}'`;

      const response = await this.drive.files.list({
        q: query,
        spaces: 'drive',
        fields: 'files(id, name, mimeType, webContentLink)',
        pageSize: 50,
      });

      return response.data.files || [];
    } catch (error) {
      console.error('✗ Error searching files:', error.message);
      throw error;
    }
  }

  /**
   * Download a file from Google Drive with full quality
   * @param {string} fileId - The Google Drive file ID
   * @returns {Promise<Object>} File stream and metadata
   */
  async downloadFile(fileId) {
    if (!this.initialized) {
      throw new Error('Google Drive API not initialized. Call initialize() first.');
    }

    try {
      // Get file metadata
      const metadata = await this.drive.files.get({
        fileId,
        fields: 'name, mimeType, size',
      });

      // Get file content as stream
      const response = await this.drive.files.get(
        {
          fileId,
          alt: 'media',
        },
        { responseType: 'stream' }
      );

      return {
        stream: response.data,
        fileName: metadata.data.name,
        mimeType: metadata.data.mimeType,
        size: metadata.data.size,
      };
    } catch (error) {
      console.error('✗ Error downloading file from Google Drive:', error.message);
      throw error;
    }
  }
}

module.exports = new GoogleDriveManager();
