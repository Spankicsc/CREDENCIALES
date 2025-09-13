import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertTemplateSchema, insertStudentSchema } from "@shared/schema";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import FormData from "form-data";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure multer for file uploads
const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "image/png" || file.mimetype === "image/jpeg") {
      cb(null, true);
    } else {
      cb(new Error("Only PNG and JPEG files are allowed"));
    }
  },
});

// Google Drive folder ID for infantiles photos
const INFANTILES_DRIVE_FOLDER_ID = '1O1c8yff7gPUZeNVd8OTSuqEBq50YzB9F';

// Global storage for credentials (in-memory cache) with template type tracking
let globalCredentialsCache: { 
  credentials: any[], 
  templateType: string | null, 
  sheetsUrl: string | null 
} = {
  credentials: [],
  templateType: null,
  sheetsUrl: null
};

async function getInfantilesPhotosFromDrive() {
  try {
    console.log(`Getting infantiles photos from Drive folder: ${INFANTILES_DRIVE_FOLDER_ID}`);
    
    if (!process.env.GOOGLE_DRIVE_API_KEY) {
      console.log('WARNING: GOOGLE_DRIVE_API_KEY not found in environment');
      return [];
    }
    
    // Use Google Drive API to list files in the folder
    const apiUrl = `https://www.googleapis.com/drive/v3/files?q='${INFANTILES_DRIVE_FOLDER_ID}'+in+parents&key=${process.env.GOOGLE_DRIVE_API_KEY}&fields=files(id,name,webViewLink,webContentLink)`;
    
    const response = await fetch(apiUrl);
    
    if (!response.ok) {
      console.error(`Google Drive API error: ${response.status} ${response.statusText}`);
      const errorText = await response.text();
      console.error('Error details:', errorText);
      return [];
    }
    
    const data = await response.json();
    console.log('Google Drive API response:', JSON.stringify(data, null, 2));
    
    if (!data.files || data.files.length === 0) {
      console.log('No files found in Google Drive folder');
      return [];
    }
    
    // Convert Drive files to usable image URLs with filenames
    const photos = data.files
      .filter((file: any) => {
        // Filter only image files
        const name = file.name.toLowerCase();
        return name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png') || name.endsWith('.gif');
      })
      .map((file: any) => {
        // Convert to direct image URL using thumbnail endpoint for better HTML compatibility
        return {
          url: `https://drive.google.com/thumbnail?id=${file.id}&sz=w400`,
          downloadUrl: file.webContentLink || `https://drive.google.com/uc?id=${file.id}&export=download`,
          filename: file.name
        };
      });
    
    console.log(`Found ${photos.length} image files in Drive folder:`, photos.map(p => p.filename));
    return photos;
    
  } catch (error: any) {
    console.error('Error fetching photos from Google Drive:', error);
    return [];
  }
}

async function uploadToImgBB(buffer: Buffer, filename: string) {
  try {
    const base64 = buffer.toString('base64');
    
    const formData = new URLSearchParams();
    formData.append('image', base64);
    
    const response = await fetch(`https://api.imgbb.com/1/upload?key=${process.env.IMGBB_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData,
    });
    
    if (!response.ok) {
      throw new Error(`ImgBB upload failed: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (!data.success) {
      throw new Error('ImgBB upload failed: ' + data.error?.message);
    }
    
    return data.data.url;
  } catch (error) {
    console.error('Error uploading to ImgBB:', error);
    throw error;
  }
}

async function fetchGoogleSheetsData(sheetsUrl: string) {
  try {
    // Extract sheet ID from URL
    const match = sheetsUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (!match) {
      throw new Error("Invalid Google Sheets URL");
    }
    
    const sheetId = match[1];
    const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`;
    
    const response = await fetch(csvUrl);
    if (!response.ok) {
      throw new Error("Failed to fetch Google Sheets data");
    }
    
    const csvData = await response.text();
    const rows = csvData.split("\n").map(row => row.split(","));
    
    // Skip header row and process data
    const students = rows.slice(1).map(row => ({
      name: row[1]?.replace(/"/g, "").trim() || "",
      grade: row[2]?.replace(/"/g, "").trim() || "",
      photoNumber: row[3]?.replace(/"/g, "").trim() || "",
    })).filter(student => student.name && student.grade && student.photoNumber);
    
    return students;
  } catch (error) {
    console.error("Error fetching Google Sheets data:", error);
    throw error;
  }
}

function extractSheetId(sheetsUrl: string): string {
  const match = sheetsUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!match) {
    throw new Error("Invalid Google Sheets URL");
  }
  return match[1];
}

function parseCSVRow(row: string): string[] {
  const result = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < row.length; i++) {
    const char = row[i];
    
    if (char === '"') {
      // Check for escaped quotes
      if (i + 1 < row.length && row[i + 1] === '"') {
        current += '"';
        i++; // Skip the next quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  // Add the last field
  result.push(current.trim());
  
  return result;
}

async function sendWebhook(studentData: any) {
  try {
    console.log("=== SENDING WEBHOOK ===");
    console.log("Webhook URL: https://hook.us1.make.com/uy9zulk91eyxzssniha264ohrpp1ihlc");
    console.log("Sending data:", JSON.stringify(studentData, null, 2));
    
    const response = await fetch("https://hook.us1.make.com/uy9zulk91eyxzssniha264ohrpp1ihlc", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(studentData),
    });
    
    console.log("Webhook response status:", response.status);
    console.log("Webhook response headers:", response.headers);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.log("Webhook error response:", errorText);
      throw new Error(`Webhook failed: ${response.status} ${response.statusText} - ${errorText}`);
    }
    
    // Make.com webhook returns "Accepted" as plain text, not JSON
    const responseText = await response.text();
    console.log("Webhook success response:", responseText);
    return { success: true, response: responseText };
  } catch (error) {
    console.error("Error sending webhook:", error);
    throw error;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Template routes
  app.post("/api/templates", upload.single("image"), async (req, res) => {
    try {
      console.log("Upload request:", {
        file: req.file ? "File present" : "No file",
        body: req.body,
        headers: req.headers['content-type']
      });
      
      if (!req.file) {
        console.log("No file in request");
        return res.status(400).json({ message: "No file uploaded" });
      }
      
      const { name, orientation } = req.body;
      if (!name) {
        return res.status(400).json({ message: "Template name is required" });
      }
      
      // Validate orientation
      const validOrientation = orientation === "vertical" ? "vertical" : "horizontal";
      
      // Upload to ImgBB
      const imgbbUrl = await uploadToImgBB(req.file.buffer, req.file.originalname);
      
      const templateData = {
        name,
        filename: req.file.originalname,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        orientation: validOrientation,
        imgbbUrl,
      };
      
      const template = await storage.createTemplate(templateData);
      res.json(template);
    } catch (error) {
      console.error("Template upload error:", error);
      res.status(500).json({ message: "Failed to upload template" });
    }
  });
  
  app.get("/api/templates", async (req, res) => {
    try {
      const templates = await storage.getTemplates();
      res.json(templates);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch templates" });
    }
  });
  
  app.delete("/api/templates/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const template = await storage.getTemplate(id);
      
      if (!template) {
        return res.status(404).json({ message: "Template not found" });
      }
      
      // Delete file from filesystem
      const filePath = path.join(uploadDir, template.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      
      const deleted = await storage.deleteTemplate(id);
      if (deleted) {
        res.json({ message: "Template deleted successfully" });
      } else {
        res.status(404).json({ message: "Template not found" });
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to delete template" });
    }
  });
  
  app.get("/api/templates/:id/image", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const template = await storage.getTemplate(id);
      
      if (!template) {
        return res.status(404).json({ message: "Template not found" });
      }
      
      // Redirect to ImgBB URL
      res.redirect(template.imgbbUrl);
    } catch (error) {
      res.status(500).json({ message: "Failed to serve template image" });
    }
  });
  
  // Google Sheets integration
  app.post("/api/sheets/load", async (req, res) => {
    try {
      const { sheetsUrl } = req.body;
      if (!sheetsUrl) {
        return res.status(400).json({ message: "Sheets URL is required" });
      }
      
      // Clear previous credentials cache when loading new student data
      globalCredentialsCache = {
        credentials: [],
        templateType: null,
        sheetsUrl: null
      };
      console.log('Cleared previous credentials cache when loading new students');
      
      const studentsData = await fetchGoogleSheetsData(sheetsUrl);
      
      // Delete existing students for this sheets URL
      await storage.deleteStudentsBySheetsUrl(sheetsUrl);
      
      // Create new students
      const students = [];
      for (const studentData of studentsData) {
        const student = await storage.createStudent({
          ...studentData,
          sheetsUrl,
          templateId: null,
        });
        students.push(student);
      }
      
      res.json(students);
    } catch (error) {
      res.status(500).json({ message: "Failed to load Google Sheets data" });
    }
  });
  
  // Student routes
  app.get("/api/students", async (req, res) => {
    try {
      const students = await storage.getStudents();
      res.json(students);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch students" });
    }
  });
  
  app.put("/api/students/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { templateId } = req.body;
      
      // Validate student ID
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid student ID" });
      }
      
      // Convert "none" string to null for database, handle null values properly
      let actualTemplateId = null;
      if (templateId !== "none" && templateId !== null && templateId !== undefined) {
        const parsedTemplateId = parseInt(templateId);
        if (!isNaN(parsedTemplateId)) {
          actualTemplateId = parsedTemplateId;
        }
      }
      
      console.log("Updating student", id, "with templateId:", actualTemplateId);
      
      const student = await storage.updateStudent(id, { templateId: actualTemplateId });
      if (student) {
        res.json(student);
      } else {
        res.status(404).json({ message: "Student not found" });
      }
    } catch (error) {
      console.error("Error updating student:", error);
      res.status(500).json({ message: "Failed to update student" });
    }
  });


  
  // Create credentials
  app.post("/api/credentials/create", async (req, res) => {
    try {
      console.log("=== CREDENTIALS CREATE ENDPOINT ===");
      console.log("Request body:", req.body);
      
      const { studentIds } = req.body;
      if (!studentIds || !Array.isArray(studentIds)) {
        console.log("Invalid studentIds:", studentIds);
        return res.status(400).json({ message: "Student IDs are required" });
      }
      
      console.log("Processing student IDs:", studentIds);
      const results = [];
      
      for (const studentId of studentIds) {
        console.log(`Processing student ID: ${studentId}`);
        
        const student = await storage.getStudent(studentId);
        console.log(`Found student:`, student);
        
        if (!student || !student.templateId) {
          console.log(`Student ${studentId} not found or no template selected`);
          results.push({
            studentId,
            success: false,
            error: "Student not found or no template selected",
          });
          continue;
        }
        
        const template = await storage.getTemplate(student.templateId);
        console.log(`Found template:`, template);
        
        if (!template) {
          console.log(`Template ${student.templateId} not found for student ${studentId}`);
          results.push({
            studentId,
            success: false,
            error: "Template not found",
          });
          continue;
        }
        
        try {
          const webhookData = {
            // Student data
            studentName: student.name,
            grade: student.grade || '',
            photoNumber: student.photoNumber || '',
            
            // Professor data (empty for students)
            nombre: '',
            puesto: '',
            matricula: '',
            lugarFecha: '',
            numeroFoto: '',
            
            // Template data
            templateName: template.name,
            templateId: template.id,
            templateImageUrl: template.imgbbUrl,
            orientation: template.orientation,
            
            // Type indicator
            isHorizontalesTab: false
          };
          
          console.log("Sending webhook for student:", student.name, "with data:", webhookData);
          const webhookResult = await sendWebhook(webhookData);
          console.log("Webhook sent successfully for student:", student.name, "Result:", webhookResult);
          
          results.push({
            studentId,
            success: true,
          });
        } catch (error: any) {
          console.error("Error sending webhook for student:", student.name, error);
          results.push({
            studentId,
            success: false,
            error: "Failed to send webhook: " + (error?.message || error),
          });
        }
      }
      
      console.log("Final results:", results);
      res.json({ results });
    } catch (error: any) {
      console.error("Critical error in credentials/create endpoint:", error);
      res.status(500).json({ message: "Failed to create credentials: " + (error?.message || error) });
    }
  });

  // Debug endpoint to see all sheet tabs and their data
  app.post("/api/debug/sheets", async (req, res) => {
    try {
      const { sheetsUrl } = req.body;
      const sheetId = extractSheetId(sheetsUrl);
      const results = [];
      
      // Test a wider range of GIDs to find all tabs
      const testGids = ['0', '1', '2', '3', '4', '5', '827070413', '1578993480'];
      
      for (const gid of testGids) {
        try {
          const testUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
          const response = await fetch(testUrl);
          
          if (response.ok) {
            const data = await response.text();
            
            if (data.trim().startsWith('<HTML>') || data.trim().startsWith('<!DOCTYPE')) {
              results.push({
                gid,
                status: 'private_or_restricted',
                message: 'Returns HTML instead of CSV'
              });
            } else {
              const lines = data.split('\n');
              const firstRow = lines[0] || '';
              const dataRowCount = lines.filter(line => line.trim()).length - 1;
              
              results.push({
                gid,
                status: 'accessible',
                headers: firstRow,
                rowCount: dataRowCount,
                sampleData: lines.slice(1, 3) // First 2 data rows
              });
            }
          } else {
            results.push({
              gid,
              status: `error_${response.status}`,
              message: `HTTP ${response.status}`
            });
          }
        } catch (e: any) {
          results.push({
            gid,
            status: 'error',
            message: e?.message || 'Unknown error'
          });
        }
      }
      
      res.json({ sheetId, results });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'Unknown error' });
    }
  });

  // New credentials dashboard routes
  app.post("/api/credentials/load", async (req, res) => {
    try {
      const { sheetsUrl, templateType, customGid } = req.body;
      if (!sheetsUrl) {
        return res.status(400).json({ message: "Sheets URL is required" });
      }
      
      // Clear previous credentials cache if template type or sheet URL changed
      const cacheNeedsClearing = 
        globalCredentialsCache.templateType !== templateType ||
        globalCredentialsCache.sheetsUrl !== sheetsUrl ||
        globalCredentialsCache.credentials.length === 0;
        
      if (cacheNeedsClearing) {
        globalCredentialsCache = {
          credentials: [],
          templateType: templateType,
          sheetsUrl: sheetsUrl
        };
        console.log(`Cleared previous credentials cache. New template type: ${templateType}`);
      } else {
        console.log(`Using cached credentials for template type: ${templateType}`);
      }
      
      // Extract sheet ID from URL
      const match = sheetsUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (!match) {
        return res.status(400).json({ message: "Invalid Google Sheets URL" });
      }
      
      const sheetId = match[1];
      
      // Determine which tab to use based on template type
      let gid = '1578993480'; // Default to Credencialesx8 tab
      let useHorizontalesTab = false;
      
      if (templateType === 'horizontales') {
        // Use Horizontales tab specifically for professors
        useHorizontalesTab = true;
        console.log("=== SEARCHING FOR HORIZONTALES TAB ===");
        
        // Extract all possible GIDs to try
        let possibleGids = [];
        
        // If a custom GID is provided, try it first
        if (customGid && customGid.trim()) {
          possibleGids.push(customGid.trim());
          console.log("Using custom GID:", customGid.trim());
        }
        
        // First try the current URL GID if it exists
        const urlGidMatch = sheetsUrl.match(/gid=(\d+)/);
        if (urlGidMatch) {
          possibleGids.push(urlGidMatch[1]);
        }
        
        // Try common GIDs for first few tabs
        possibleGids.push('0', '1', '2', '3', '4', '5');
        
        // Try some known specific GIDs from your sheets
        possibleGids.push('827070413', '1578993480');
        
        // Try a wider range of possible GIDs for additional tabs
        for (let i = 6; i <= 20; i++) {
          possibleGids.push(i.toString());
        }
        
        console.log("Will test these GIDs:", possibleGids);
        
        let foundHorizontales = false;
        
        for (const testGid of possibleGids) {
          try {
            const testUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${testGid}`;
            console.log(`Testing URL: ${testUrl}`);
            const testResponse = await fetch(testUrl);
            if (testResponse.ok) {
              const testData = await testResponse.text();
              
              // Check if Google Sheets returned HTML instead of CSV (permission issue)
              if (testData.trim().startsWith('<HTML>') || testData.trim().startsWith('<!DOCTYPE')) {
                console.log(`GID ${testGid} returned HTML - access denied or not public`);
                continue;
              }
              
              const testRows = testData.split("\n");
              const firstRow = testRows[0] || '';
              
              console.log(`GID ${testGid} - Raw first row: "${firstRow}"`);
              console.log(`GID ${testGid} - Lowercase first row: "${firstRow.toLowerCase()}"`);
              
              // Much more flexible detection - look for exact professor headers
              const lowerRow = firstRow.toLowerCase();
              const hasNombre = lowerRow.includes('nombre');
              const hasPuesto = lowerRow.includes('puesto');
              const hasMatricula = lowerRow.includes('matricula');
              const hasLugar = lowerRow.includes('lugar');
              const hasNumero = lowerRow.includes('numero');
              
              console.log(`GID ${testGid} detection:`, {
                hasNombre, hasPuesto, hasMatricula, hasLugar, hasNumero
              });
              
              // Check if this looks like the Horizontales tab (professor data)
              const isHorizontalesTab = (hasNombre && hasPuesto && hasMatricula) || 
                                       (hasPuesto && hasMatricula && hasLugar) ||
                                       (hasMatricula && hasNumero && hasLugar);
              
              console.log(`GID ${testGid} isHorizontalesTab: ${isHorizontalesTab}`);
              
              if (isHorizontalesTab) {
                gid = testGid;
                foundHorizontales = true;
                console.log(`✓ FOUND Horizontales tab at gid: ${testGid} with headers: ${firstRow}`);
                break;
              } else {
                console.log(`✗ GID ${testGid} does not match professor headers`);
              }
            } else {
              console.log(`✗ Could not fetch gid ${testGid}: ${testResponse.status}`);
            }
          } catch (e: any) {
            console.log(`✗ Error accessing gid ${testGid}:`, e?.message || 'Unknown error');
          }
        }
        
        if (!foundHorizontales) {
          console.log("⚠️  WARNING: Could not find Horizontales tab with expected headers");
          console.log("This usually means:");
          console.log("1. The Google Sheet is not public");
          console.log("2. There's no tab named 'Horizontales'");
          console.log("3. The tab exists but doesn't have the required headers:");
          console.log("   Nombre | Puesto | Matricula | Lugar y Fecha | Numero de Foto");
          gid = '0'; // Default fallback
        }
      }
      
      // Use the determined gid
      const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
      
      const response = await fetch(csvUrl);
      if (!response.ok) {
        throw new Error("Failed to fetch credentials data from Google Sheets");
      }
      
      const csvData = await response.text();
      
      // Debug: Log the raw response
      console.log(`Raw CSV response (first 200 chars): ${csvData.substring(0, 200)}`);
      
      // Check if we got HTML instead of CSV
      if (csvData.trim().startsWith('<')) {
        console.log('ERROR: Received HTML instead of CSV data');
        throw new Error('Google Sheets returned HTML instead of CSV. The sheet may not be public or the URL is incorrect.');
      }
      
      const rows = csvData.split("\n");
      console.log(`Split into ${rows.length} rows`);
      
      let credentials = [];
      for (let i = 1; i < rows.length; i++) { // Skip header row
        const row = rows[i];
        if (!row.trim()) continue;
        
        // Parse CSV row properly handling quoted values with commas
        const columns = parseCSVRow(row);
        
        // Determine which column to use for image URL based on template type and tab
        let imageUrl = '';
        let studentName = '';
        
        if (useHorizontalesTab) {
          // Horizontales tab: Nombre, Puesto, Matricula, Lugar y Fecha, Numero de Foto
          // Structure: Col A=Nombre, Col B=Puesto, Col C=Matricula, Col D=Lugar y Fecha, Col E=Numero de Foto
          
          studentName = columns[0]?.replace(/"/g, "").trim() || `Profesor ${i + 1}`;
          
          // Check if any column contains an image URL
          for (let j = 0; j < columns.length; j++) {
            const col = columns[j]?.replace(/"/g, "").trim() || '';
            if (col.startsWith('http')) {
              imageUrl = col;
              break;
            }
          }
          
          // Skip only if the row has no name at all
          if (!studentName) continue;
        } else if (templateType === 'credencialesx8') {
          // Use column A for CredencialesX8
          imageUrl = columns[0]?.replace(/"/g, "").trim() || '';
          studentName = columns[1]?.replace(/"/g, "").trim() || `Estudiante ${i + 1}`;
        } else if (templateType === 'infantilesx6' || templateType === 'infantilesx12') {
          // For infantiles, we'll get photos from Google Drive instead of column E
          // We still get the student name from column B (index 1)
          imageUrl = ''; // Will be filled with Drive photos later
          studentName = columns[1]?.replace(/"/g, "").trim() || `Estudiante ${i + 1}`;
        } else {
          // Default to column A
          imageUrl = columns[0]?.replace(/"/g, "").trim() || '';
          studentName = columns[1]?.replace(/"/g, "").trim() || `Estudiante ${i + 1}`;
        }
        
        // For non-Horizontales tabs, skip if not a valid image URL (except for infantiles which get images from Drive)
        // For Horizontales tabs, we show professors even without image URLs
        // For infantiles templates, we don't skip because images come from Google Drive
        if (!useHorizontalesTab && 
            templateType !== 'infantilesx6' && 
            templateType !== 'infantilesx12' && 
            (!imageUrl || !imageUrl.startsWith('http'))) {
          continue;
        }
        
        const credentialItem: any = {
          row: i + 1,
          imageUrl: imageUrl || null,
          studentName,
          isHorizontalesTab: useHorizontalesTab,
        };
        
        if (useHorizontalesTab) {
          // Horizontales tab structure: Nombre, Puesto, Matricula, Lugar y Fecha, Numero de Foto
          // Columns: A=0, B=1, C=2, D=3, E=4
          credentialItem.nombre = columns[0]?.replace(/"/g, "").trim() || '';
          credentialItem.puesto = columns[1]?.replace(/"/g, "").trim() || '';
          credentialItem.matricula = columns[2]?.replace(/"/g, "").trim() || '';
          credentialItem.lugarFecha = columns[3]?.replace(/"/g, "").trim() || '';
          credentialItem.numeroFoto = columns[4]?.replace(/"/g, "").trim() || ''; // Column E
          
          console.log(`Professor row ${i+1} - Raw columns:`, columns);
          console.log(`Professor row ${i+1} - Parsed data:`, {
            nombre: credentialItem.nombre,
            puesto: credentialItem.puesto,
            matricula: credentialItem.matricula,
            lugarFecha: credentialItem.lugarFecha,
            numeroFoto: credentialItem.numeroFoto
          });
        } else {
          // Regular structure
          credentialItem.columnB = columns[1]?.replace(/"/g, "").trim() || '';
          credentialItem.columnC = columns[2]?.replace(/"/g, "").trim() || '';
          credentialItem.columnD = columns[3]?.replace(/"/g, "").trim() || '';
          credentialItem.columnE = columns[4]?.replace(/"/g, "").trim() || '';
          credentialItem.columnF = columns[5]?.replace(/"/g, "").trim() || '';
          credentialItem.columnG = columns[6]?.replace(/"/g, "").trim() || '';
          credentialItem.columnH = columns[7]?.replace(/"/g, "").trim() || '';
        }
        
        credentials.push(credentialItem);
      }
      
      // If this is an infantiles template, create credentials based on Google Drive photos instead of sheet data
      if (templateType === 'infantilesx6' || templateType === 'infantilesx12') {
        console.log('Loading photos from Google Drive for infantiles template...');
        const drivePhotos = await getInfantilesPhotosFromDrive();
        
        if (drivePhotos.length > 0) {
          // Clear existing credentials and create new ones based on Drive photos
          credentials = [];
          
          // Create one credential per photo in Drive
          drivePhotos.forEach((photo: any, index: number) => {
            // Extract photo number from filename (e.g., DSC_2889.JPG -> 2889)
            let photoNumber = `${index + 1}`; // Fallback to index
            
            if (photo.filename) {
              const match = photo.filename.match(/\d+/); // Extract first number found in filename
              if (match) {
                photoNumber = match[0];
              }
            }
            
            const credentialItem = {
              row: index + 1,
              imageUrl: photo.url,
              downloadUrl: photo.downloadUrl, // Add download URL for webhook
              studentName: `Foto ${photoNumber}`,
              isHorizontalesTab: false,
              columnB: `Foto ${photoNumber}`,
              columnC: '',
              columnD: '',
              columnE: '',
              columnF: '',
              columnG: '',
              columnH: ''
            };
            credentials.push(credentialItem);
          });
          
          console.log(`Created ${credentials.length} infantiles credentials from ${drivePhotos.length} Google Drive photos`);
        } else {
          console.log('No photos found in Google Drive folder');
        }
      }
      
      // Store credentials in global cache
      globalCredentialsCache.credentials = [...credentials];
      console.log(`Stored ${credentials.length} credentials in cache for template type: ${templateType}`);
      
      res.json({ credentials, useHorizontalesTab });
    } catch (error) {
      console.error("Error loading credentials:", error);
      res.status(500).json({ message: "Failed to load credentials from Google Sheets" });
    }
  });

  // New endpoint to get infantiles photos from Google Drive
  app.get("/api/infantiles/photos", async (req, res) => {
    try {
      const photos = await getInfantilesPhotosFromDrive();
      res.json({ photos });
    } catch (error: any) {
      console.error("Error getting infantiles photos:", error);
      res.status(500).json({ message: "Failed to get infantiles photos from Drive", error: error?.message || error });
    }
  });

  // New endpoint to clear credentials cache
  app.post("/api/credentials/clear-cache", async (req, res) => {
    try {
      globalCredentialsCache = {
        credentials: [],
        templateType: null,
        sheetsUrl: null
      };
      console.log('Credentials cache cleared via API endpoint');
      res.json({ message: "Cache cleared successfully" });
    } catch (error: any) {
      console.error("Error clearing cache:", error);
      res.status(500).json({ message: "Failed to clear cache", error: error?.message || error });
    }
  });

  // New endpoint to clear all students
  app.post("/api/students/clear-all", async (req, res) => {
    try {
      // Delete all students from database
      const result = await storage.clearAllStudents();
      console.log('All students cleared from database');
      res.json({ message: "All students cleared successfully", cleared: result });
    } catch (error: any) {
      console.error("Error clearing students:", error);
      res.status(500).json({ message: "Failed to clear students", error: error?.message || error });
    }
  });

  app.post("/api/credentials/send-selected", async (req, res) => {
    try {
      const { credentials, webhookUrl, templateType, useHorizontalesTab } = req.body;
      
      if (!credentials || !Array.isArray(credentials)) {
        return res.status(400).json({ message: "Credentials array is required" });
      }
      
      if (!webhookUrl) {
        return res.status(400).json({ message: "Webhook URL is required" });
      }
      
      // For partes-traseras, send one webhook call per selected template
      if (templateType === 'partes-traseras') {
        const results = [];
        
        for (const credential of credentials) {
          const webhookData: { [key: string]: string } = {};
          
          // Add classification and type variables
          webhookData['Clasificacion'] = 'CredencialesX8';
          webhookData['Tipo'] = 'Trasera';
          
          // Use template name for Nombre
          webhookData['Nombre'] = credential.studentName || '';
          webhookData['Numero'] = '';
          
          // Use downloadUrl (ImgBB URL) for webhook, repeat the same template link 8 times
          const linkToUse = credential.downloadUrl || credential.imageUrl;
          for (let i = 1; i <= 8; i++) {
            webhookData[`Link Imagen ${i}`] = linkToUse;
          }
          
          // Fill remaining slots (9-12) with empty strings
          for (let i = 9; i <= 12; i++) {
            webhookData[`Link Imagen ${i}`] = "";
          }
          
          // Add orientation from template
          webhookData['orientacion'] = credential.columnF || 'horizontal';
          
          try {
            const response = await fetch(webhookUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify(webhookData),
            });
            
            if (!response.ok) {
              throw new Error(`Webhook failed: ${response.status} ${response.statusText}`);
            }
            
            const responseText = await response.text();
            results.push({
              credential: credential.studentName,
              success: true,
              response: responseText
            });
          } catch (webhookError: any) {
            console.error(`Error sending webhook for ${credential.studentName}:`, webhookError);
            results.push({
              credential: credential.studentName,
              success: false,
              error: webhookError.message
            });
          }
        }
        
        const successCount = results.filter(r => r.success).length;
        return res.json({ 
          success: true, 
          message: `Sent ${successCount}/${credentials.length} partes traseras successfully`,
          results
        });
      }
      
      // For infantiles templates, send one webhook call per selected credential
      if (templateType === 'infantilesx6' || templateType === 'infantilesx12') {
        const results = [];
        const maxImages = templateType === 'infantilesx6' ? 6 : 12;
        
        for (const credential of credentials) {
          const webhookData: { [key: string]: string } = {};
          
          // Add classification and type variables
          webhookData['Clasificacion'] = templateType === 'infantilesx6' ? 'InfantilesX6' : 'InfantilesX12';
          webhookData['Tipo'] = 'Frontal';
          
          // Extract just the number from studentName (e.g., "Foto 2898" -> "2898")
          const studentName = credential.studentName || '';
          const match = studentName.match(/\d+/); // Extract first number
          webhookData['Nombre'] = match ? match[0] : '';
          webhookData['Numero'] = credential.columnC || '';
          
          // Use downloadUrl for webhook, repeat the same image for all slots
          const linkToUse = credential.downloadUrl || credential.imageUrl;
          for (let i = 1; i <= maxImages; i++) {
            webhookData[`Link Imagen ${i}`] = linkToUse;
          }
          
          // Fill remaining slots (7-12 for x6, nothing for x12) with empty strings
          for (let i = maxImages + 1; i <= 12; i++) {
            webhookData[`Link Imagen ${i}`] = "";
          }
          
          // Add orientation for infantiles (default to horizontal)
          webhookData['orientacion'] = 'horizontal';
          
          try {
            const response = await fetch(webhookUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify(webhookData),
            });
            
            if (!response.ok) {
              throw new Error(`Webhook failed: ${response.status} ${response.statusText}`);
            }
            
            const responseText = await response.text();
            results.push({
              credential: credential.studentName,
              success: true,
              response: responseText
            });
          } catch (webhookError: any) {
            console.error(`Error sending webhook for ${credential.studentName}:`, webhookError);
            results.push({
              credential: credential.studentName,
              success: false,
              error: webhookError.message
            });
          }
        }
        
        const successCount = results.filter(r => r.success).length;
        return res.json({ 
          success: true, 
          message: `Sent ${successCount}/${credentials.length} credentials successfully`,
          results
        });
      }
      
      // For non-infantiles templates (credencialesx8, horizontales), use original logic
      const webhookData: { [key: string]: string } = {};
      
      // Add classification and type variables
      webhookData['Clasificacion'] = templateType === 'credencialesx8' ? 'CredencialesX8' : 'Horizontales';
      webhookData['Tipo'] = 'Frontal';
      
      // Add student name and additional info from first selected credential
      if (credentials.length > 0) {
        const firstCredential = credentials[0];
        
        if (useHorizontalesTab && firstCredential.isHorizontalesTab) {
          // Use Horizontales tab structure
          webhookData['Nombre'] = firstCredential.nombre || '';
          webhookData['Puesto'] = firstCredential.puesto || '';
          webhookData['Matricula'] = firstCredential.matricula || '';
          webhookData['Lugar_y_Fecha'] = firstCredential.lugarFecha || '';
          webhookData['Numero_de_Foto'] = firstCredential.numeroFoto || '';
        } else {
          // Use regular structure
          webhookData['Nombre'] = firstCredential.studentName || '';
          webhookData['Numero'] = firstCredential.columnC || '';
        }
      } else {
        webhookData['Nombre'] = '';
        if (useHorizontalesTab) {
          webhookData['Puesto'] = '';
          webhookData['Matricula'] = '';
          webhookData['Lugar_y_Fecha'] = '';
          webhookData['Numero_de_Foto'] = '';
        } else {
          webhookData['Numero'] = '';
        }
      }
      
      if (templateType === 'credencialesx8') {
        // For CredencialesX8, send multiple calls if more than 8 credentials
        const results = [];
        const batchSize = 8;
        const totalBatches = Math.ceil(credentials.length / batchSize);
        
        for (let batchIndex = 0; batchIndex < totalBatches; batchIndex++) {
          const batchWebhookData = { ...webhookData }; // Copy base data
          const startIndex = batchIndex * batchSize;
          const endIndex = Math.min(startIndex + batchSize, credentials.length);
          const batchCredentials = credentials.slice(startIndex, endIndex);
          
          console.log(`Sending CredencialesX8 batch ${batchIndex + 1}/${totalBatches} (credentials ${startIndex + 1}-${endIndex})`);
          
          // Add image links for this batch
          for (let i = 0; i < batchSize; i++) {
            const linkNumber = i + 1;
            if (i < batchCredentials.length) {
              batchWebhookData[`Link Imagen ${linkNumber}`] = batchCredentials[i].imageUrl;
            } else {
              batchWebhookData[`Link Imagen ${linkNumber}`] = "";
            }
          }
          
          // Fill slots 9-12 with empty strings for consistency
          for (let i = 9; i <= 12; i++) {
            batchWebhookData[`Link Imagen ${i}`] = "";
          }
          
          // Add orientation from column F for CredencialesX8
          if (batchCredentials.length > 0) {
            batchWebhookData['orientacion'] = batchCredentials[0].columnF || 'horizontal';
          } else {
            batchWebhookData['orientacion'] = 'horizontal';
          }
          
          try {
            const response = await fetch(webhookUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify(batchWebhookData),
            });
            
            if (!response.ok) {
              throw new Error(`Webhook failed: ${response.status} ${response.statusText}`);
            }
            
            const responseText = await response.text();
            results.push({
              batch: batchIndex + 1,
              success: true,
              credentialsCount: batchCredentials.length,
              response: responseText
            });
          } catch (batchError: any) {
            console.error(`Error sending CredencialesX8 batch ${batchIndex + 1}:`, batchError);
            results.push({
              batch: batchIndex + 1,
              success: false,
              credentialsCount: batchCredentials.length,
              error: batchError.message
            });
          }
        }
        
        const successfulBatches = results.filter(r => r.success).length;
        return res.json({ 
          success: successfulBatches > 0, 
          message: `Sent ${successfulBatches}/${totalBatches} batches successfully for CredencialesX8`,
          results
        });
      }
      
      // For non-credencialesx8 templates, use original single webhook logic
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(webhookData),
      });
      
      if (!response.ok) {
        throw new Error(`Webhook failed: ${response.status} ${response.statusText}`);
      }
      
      const responseText = await response.text();
      res.json({ 
        success: true, 
        message: "Credentials sent successfully",
        response: responseText 
      });
    } catch (error) {
      console.error("Error sending credentials:", error);
      res.status(500).json({ message: "Failed to send credentials to webhook" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
