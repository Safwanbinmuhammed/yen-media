# Backend Documentation

## Quick Reference

### File Structure
```
backend/
├── server.js                    # Main Express server
├── googleDriveManager.js        # Google Drive API wrapper
├── cacheManager.js              # In-memory caching system
├── package.json                 # Dependencies & scripts
├── .env                         # Configuration (YOUR SECRETS)
├── .env.example                 # Configuration template
├── .gitignore                   # Files to not commit
└── service-account-key.json     # Google Cloud credentials (YOUR SECRET KEY)
```

### Running the Server

**Development Mode** (with auto-reload):
```bash
npm install   # First time only
npm run dev
```

**Production Mode**:
```bash
npm install
npm start
```

Server runs on `http://localhost:3001` by default.

---

## Environment Variables

| Variable | Example | Description |
|----------|---------|-------------|
| `SERVICE_ACCOUNT_PATH` | `./service-account-key.json` | Path to Google Cloud JSON key |
| `DRIVE_FOLDER_ID` | `1abc2def...` | Google Drive folder ID containing photos |
| `PORT` | `3001` | Server port |
| `NODE_ENV` | `development` | Environment (development/production) |
| `CACHE_DURATION_MINUTES` | `60` | How long to cache photos before refreshing |
| `FRONTEND_URL` | `http://localhost:3000` | Frontend domain (for CORS) |

---

## API Endpoints

### GET /api/health
Check server and Google Drive connection status.

```bash
curl http://localhost:3001/api/health
```

**Response:**
```json
{
  "status": "OK",
  "driveConnected": true,
  "timestamp": "2024-01-25T10:30:00.000Z"
}
```

---

### GET /api/photos
Fetch all photos from configured Google Drive folder.

**Query Parameters:**
- `skipCache=true` - Force refresh from Google Drive (ignores cache)

```bash
# Get cached photos (fast)
curl http://localhost:3001/api/photos

# Force refresh from Google Drive
curl http://localhost:3001/api/photos?skipCache=true
```

**Response:**
```json
{
  "photos": [
    {
      "id": "1KvT4mFc...",
      "name": "sunset.jpg",
      "mimeType": "image/jpeg",
      "createdTime": "2024-01-15T14:30:00Z",
      "modifiedTime": "2024-01-15T14:30:00Z",
      "thumbnailUrl": "https://drive.google.com/thumbnail?id=1KvT4mFc...&sz=w1000",
      "webViewLink": "https://drive.google.com/file/d/1KvT4mFc.../view",
      "downloadLink": "https://drive.google.com/uc?export=download&id=1KvT4mFc..."
    }
  ],
  "source": "cache",
  "timestamp": "2024-01-25T10:30:00.000Z",
  "count": 1
}
```

---

### GET /api/photos/search
Search for photos by name.

**Query Parameters:**
- `q` (required) - Search term

```bash
curl http://localhost:3001/api/photos/search?q=sunset
```

**Response:**
```json
{
  "query": "sunset",
  "results": [
    {
      "id": "1KvT4mFc...",
      "name": "sunset-beach.jpg",
      "mimeType": "image/jpeg",
      "webContentLink": "https://drive.google.com/..."
    }
  ],
  "count": 1
}
```

---

### POST /api/cache/clear
Clear all cached data (useful for testing).

```bash
curl -X POST http://localhost:3001/api/cache/clear
```

**Response:**
```json
{
  "message": "Cache cleared successfully",
  "timestamp": "2024-01-25T10:30:00.000Z"
}
```

---

### GET /api/cache/stats
View caching statistics.

```bash
curl http://localhost:3001/api/cache/stats
```

**Response:**
```json
{
  "cacheStats": {
    "keys": 1,
    "ksize": 150,
    "vsize": 5000
  },
  "timestamp": "2024-01-25T10:30:00.000Z"
}
```

---

## Code Architecture

### server.js
Main Express application file.

**Key sections:**
- **Middleware:** CORS, JSON parsing, request logging
- **Routes:** All API endpoints
- **Error handling:** 404s and exception catching
- **Startup:** Initializes Google Drive connection

### googleDriveManager.js
Wrapper around Google Drive API.

**Key methods:**
```javascript
// Initialize with Service Account credentials
await googleDriveManager.initialize()

// Get all images from a folder
const photos = await googleDriveManager.getImagesFromFolder(folderId)

// Search for files
const results = await googleDriveManager.searchFiles(folderId, searchTerm)
```

**What it does:**
1. Authenticates using Service Account JSON key
2. Filters files by folder and image MIME types
3. Returns enhanced data with thumbnail/download URLs
4. Handles errors gracefully

### cacheManager.js
In-memory caching system using `node-cache`.

**Key methods:**
```javascript
// Save to cache (with custom TTL)
cache.set('photos_1abc2def', photos)

// Get from cache
const cached = cache.get('photos_1abc2def')

// Clear everything
cache.flush()

// View stats
cache.getStats()
```

**How it works:**
- Stores photo lists in RAM
- Auto-expires after configurable TTL (1 hour default)
- Much faster than repeated Google Drive API calls

---

## Error Handling

### Common Error Messages

| Error | Cause | Solution |
|-------|-------|----------|
| "Service account key file not found" | Wrong path in `.env` | Check `SERVICE_ACCOUNT_PATH` value |
| "DRIVE_FOLDER_ID not configured" | Missing in `.env` | Add folder ID to `.env` |
| "Google Drive API not initialized" | Service Account failed to load | Check JSON key validity |
| "Failed to fetch photos" | Network or permission issue | Check folder sharing permissions |

### Logging
Server logs all requests and errors to console:
```
2024-01-25T10:30:00.000Z - GET /api/photos
✓ Server running at http://localhost:3001
```

---

## Performance Tips

### 1. Cache Duration
Adjust in `.env`:
```
# More frequent updates
CACHE_DURATION_MINUTES=15

# Less frequent API calls
CACHE_DURATION_MINUTES=120
```

### 2. Photo Optimization
Thumbnail URL uses `sz=w1000` (1000px width):
```javascript
thumbnailUrl: `https://drive.google.com/thumbnail?id=${file.id}&sz=w1000`
```

Adjust size in `googleDriveManager.js` if needed:
```javascript
// For smaller file size
thumbnailUrl: `https://drive.google.com/thumbnail?id=${file.id}&sz=w500`

// For higher quality
thumbnailUrl: `https://drive.google.com/thumbnail?id=${file.id}&sz=w2000`
```

### 3. Rate Limiting
Google Drive API has quotas:
- 1M requests per day per project
- 100 requests per second

Caching helps avoid hitting limits.

---

## Testing Endpoints

### Using curl
```bash
# Health check
curl http://localhost:3001/api/health

# Get all photos
curl http://localhost:3001/api/photos

# Search photos
curl http://localhost:3001/api/photos/search?q=sunset

# Clear cache
curl -X POST http://localhost:3001/api/cache/clear
```

### Using VS Code REST Client
Create `test.http`:
```http
### Health Check
GET http://localhost:3001/api/health

### Get Photos
GET http://localhost:3001/api/photos

### Force Refresh
GET http://localhost:3001/api/photos?skipCache=true

### Search
GET http://localhost:3001/api/photos/search?q=sunset

### Clear Cache
POST http://localhost:3001/api/cache/clear
```

Then right-click and "Send Request".

---

## Deployment Checklist

- [ ] All environment variables set in production
- [ ] `service-account-key.json` stored securely (not in version control)
- [ ] CORS `FRONTEND_URL` set to production frontend domain
- [ ] Node.js v14+ available on server
- [ ] npm dependencies installed
- [ ] Error logging monitored (e.g., with Sentry or DataDog)
- [ ] Health check (`/api/health`) accessible

---

## Security Notes

1. **Never commit secrets**
   - `service-account-key.json` in `.gitignore`
   - Use environment variables in production

2. **CORS Protection**
   - Only frontend domain can access backend
   - Prevent unauthorized cross-origin requests

3. **Read-only Access**
   - Service Account has "Viewer" permission
   - Cannot modify or delete files

4. **Rate Limiting** (Production)
   - Consider adding express-rate-limit package
   - Prevent abuse of search endpoint

5. **HTTPS** (Production)
   - Always use HTTPS in production
   - Vercel/Render handle this automatically

---

## Support

For issues:
1. Check logs in terminal
2. Verify `.env` configuration
3. Test endpoints with curl
4. Check Google Cloud console for API status
