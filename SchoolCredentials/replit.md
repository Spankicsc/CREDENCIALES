# Credentialing Automation

## Overview

A web application for creating and managing school credentials (student IDs) with custom templates and Google Sheets integration. Built with React frontend and Express backend using TypeScript.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **UI Library**: Radix UI components with shadcn/ui
- **Styling**: Tailwind CSS with custom CSS variables
- **State Management**: TanStack Query for server state, local state with React hooks
- **Routing**: Wouter for client-side routing
- **File Upload**: React Dropzone for drag-and-drop file handling

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **Module System**: ES Modules
- **Database**: PostgreSQL with Drizzle ORM
- **Database Provider**: Neon Database (@neondatabase/serverless)
- **File Storage**: Local filesystem with Multer
- **Session Management**: Connect-pg-simple for PostgreSQL sessions
- **API Pattern**: RESTful API with JSON responses

## Key Components

### Database Schema
- **Users**: Basic user authentication (id, username, password)
- **Templates**: File metadata for credential templates (id, name, filename, mimetype, size)
- **Students**: Student information (id, name, grade, photoNumber, templateId, sheetsUrl)

### Core Features
1. **Template Management**: Upload and manage credential templates (PNG/JPEG only, 10MB limit)
2. **Google Sheets Integration**: Import student data from Google Sheets via CSV export
3. **Student Management**: View, edit, and assign templates to students
4. **Credential Generation**: Create credentials by combining student data with templates
5. **Preview System**: Mock preview of credentials before generation
6. **Credentials Dashboard**: Visualize completed credentials from Google Sheets with multiple template types
7. **Credential Selection**: Select credentials for batch processing and webhook sending
8. **Horizontal Credentials**: Support for professor credentials with specialized data structure

### API Endpoints
- `POST /api/templates` - Upload template files
- `GET /api/templates` - List all templates
- `DELETE /api/templates/:id` - Delete template
- `POST /api/sheets/load` - Load student data from Google Sheets
- `GET /api/students` - List all students
- `PUT /api/students/:id` - Update student information
- `POST /api/credentials/create` - Generate credentials
- `POST /api/credentials/load` - Load completed credentials from Google Sheets
- `POST /api/credentials/send-selected` - Send selected credentials to webhook

## Data Flow

1. **Template Upload**: Files uploaded via multipart form data, stored locally with metadata in database
2. **Student Data Import**: Google Sheets URL converted to CSV export URL, parsed and stored in database
3. **Credential Assignment**: Students linked to templates via templateId foreign key
4. **Credential Generation**: Combines student data with template files (currently mock implementation)

## External Dependencies

### Database
- **Neon Database**: Serverless PostgreSQL hosting
- **Drizzle Kit**: Database migrations and schema management

### Google Sheets Integration
- Direct CSV export via Google Sheets public API
- No authentication required for public sheets
- Multiple sheet tabs supported:
  - "Credencialesx8" (gid=1578993480): Student credentials with orientation data
  - "Horizontales": Professor credentials with specialized structure

### Horizontales Tab Structure
For professor credentials, the "Horizontales" tab must contain:
- **Column A**: Nombre (Professor name)
- **Column B**: Puesto (Position/Role)  
- **Column C**: Matricula (ID number)
- **Column D**: Lugar y Fecha (Location and date)
- **Column E**: Numero de Foto (Photo number)
- **Image URLs**: One column must contain the credential image URLs (auto-detected)

### File Processing
- **Multer**: Multipart form data handling
- **Sharp**: Image processing (referenced but not implemented)

## Deployment Strategy

### Development
- **Server**: `npm run dev` - Node.js with tsx for TypeScript execution
- **Client**: Vite dev server with HMR and React Fast Refresh
- **Database**: `npm run db:push` - Push schema changes to database

### Production
- **Build**: `npm run build` - Vite build for client, esbuild for server
- **Server**: `npm start` - Node.js production server
- **Static Files**: Client built to `dist/public`, served by Express

### Configuration
- **Environment Variables**: DATABASE_URL required for PostgreSQL connection
- **File Storage**: Local uploads directory created automatically
- **Port**: Configurable via environment, defaults to standard Express behavior

## External Dependencies

### Image Storage
- **ImgBB API**: Cloud image hosting service for template storage
- Direct URL access for webhook integration
- Base64 upload via API key authentication

## Changelog

- July 03, 2025. Initial setup
- July 03, 2025. ImgBB integration for template storage with direct URL access
- July 03, 2025. Enhanced template gallery with vertical layout and click-to-preview functionality
- July 03, 2025. Application rebranding to "Credentialing Automation" with custom logo
- July 04, 2025. Implemented PostgreSQL database for persistent template storage
- July 04, 2025. Added webhook sending control - only sends once per student and only for students with templates
- July 04, 2025. Added template deselection functionality - users can remove template assignments
- July 04, 2025. Added results section with direct link to Google Drive folder for completed credentials
- July 10, 2025. Added credentials dashboard with Google Sheets integration for visualizing and selecting completed credentials
- July 10, 2025. Added new webhook endpoint for sending selected credentials to Make.com automation
- July 10, 2025. Modified webhook structure to send 8 specific variables: "Link Imagen 1" through "Link Imagen 8"
- July 10, 2025. Added template type selector (CredencialesX8, InfantilesX6, InfantilesX12) with different image sources and limits
- July 10, 2025. Enhanced webhook to handle variable amounts based on template type (8/6/12 image links)
- July 10, 2025. Extended webhook to support up to 12 image variables with template classification
- July 10, 2025. Added special logic for infantiles templates: single image repeated multiple times vs different images for credentials
- July 10, 2025. Changed dashboard to show student names instead of row numbers
- July 10, 2025. Corrected image sources: CredencialesX8 uses column A, Infantiles templates use column E
- July 10, 2025. Added student name and column C number to webhook payload for dashboard credentials
- July 13, 2025. Added orientation selection (horizontal/vertical) for templates with database migration and webhook integration
- July 15, 2025. Removed selection limits for credentials dashboard allowing unlimited selection
- July 15, 2025. Added "Select All" functionality for students by template and credentials dashboard
- July 15, 2025. Enhanced error handling with specific messages for already-sent webhooks
- July 15, 2025. Added webhook reset functionality to allow resending credentials when needed
- July 15, 2025. Removed webhook restrictions - now allows sending same student credentials multiple times
- July 15, 2025. Removed webhook reset button and simplified credential sending process
- July 15, 2025. Added orientation information from column F for CredencialesX8 templates
- July 15, 2025. Enhanced webhook payload to include "orientacion" field for dashboard credentials
- July 15, 2025. Added visual orientation display in credentials dashboard for x8 templates
- July 19, 2025. Added support for "Horizontales" sheet tab with specific data structure (Nombre, Puesto, Matricula, Lugar y Fecha, Numero de Foto)
- July 19, 2025. Enhanced webhook to include horizontal credential fields when using Horizontales tab
- July 19, 2025. Added automatic detection of Horizontales tab based on header content
- July 19, 2025. Updated dashboard UI to display specific fields for Horizontales vs regular credential structure
- July 19, 2025. Simplified dashboard to only show CredencialesX8 and Infantiles, removed professor/horizontal options
- July 19, 2025. Dashboard now uses single sheet (gid=1578993480) with Column A for CredencialesX8 images and Column E for Infantiles images
- July 19, 2025. Standardized webhook structure for both students and professors with consistent field mapping and orientation from template
- July 20, 2025. Integrated Google Drive API for infantiles templates - photos now sourced from specified Drive folder instead of spreadsheet columns
- July 22, 2025. Added "Partes Traseras" option to dashboard for sending pre-uploaded templates using CredencialesX8 webhook format with 8 identical template links
- September 10, 2025. Added "Tipo" classification field to webhook payloads - "Trasera" for partes traseras, "Frontal" for all other credential types
- September 12, 2025. Enhanced CredencialesX8 webhook to support multiple batches - automatically sends multiple calls for more than 8 credentials (8 per batch, empty slots filled for incomplete batches)

## User Preferences

Preferred communication style: Simple, everyday language.