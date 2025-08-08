# PDF Masker

![PDF Masker Screenshot](screenshot.png)

A web-based application for drawing white masks on PDF files and saving them as masked PDFs. Perfect for preparing documents for RAG (Retrieval-Augmented Generation) systems by hiding unnecessary content like table of contents or unwanted images.

## 🌟 Features

- **PDF Upload**: Drag & drop or file selection
- **Interactive Masking**: Draw white rectangular masks with mouse
- **Multi-page Support**: Navigate through PDF pages
- **Mask Management**: Select, move, duplicate, and delete masks
- **PDF Export**: Save masked PDFs with original quality
- **Client-side Processing**: No server required, works entirely in your browser
- **Modern UI**: Responsive design with intuitive controls

## 🎯 Use Cases

- **RAG Document Preparation**: Hide table of contents, headers, or unwanted images that could affect RAG accuracy
- **Document Redaction**: Temporarily hide sensitive information
- **Content Filtering**: Remove visual elements that interfere with text processing
- **Document Cleanup**: Prepare clean versions of documents for analysis

## 🚀 Quick Start

1. **Open the Application**
   - Download the files or clone the repository
   - Open `index.html` in your web browser (Chrome recommended)

2. **Upload a PDF**
   - Click "Select File" or drag & drop a PDF file
   - The PDF will load and display in the viewer

3. **Create Masks**
   - Click and drag on the PDF to create white rectangular masks
   - Masks will appear immediately on the document

4. **Manage Masks**
   - **Select**: Click on a mask to select it
   - **Move**: Drag selected masks to reposition
   - **Delete**: Double-click, press Delete key, or use the × button
   - **Duplicate**: Right-click and select "Duplicate Mask"
   - **Clear All**: Use "Clear Masks" button to remove all masks

5. **Save the Masked PDF**
   - Click "Save PDF" to download the masked version
   - The file will be saved with a timestamp

## 🛠️ Installation
1. Download all files from this repository
2. Extract to a folder
3. Open `index.html` in Chrome browser

## 📋 Requirements

- **Browser**: Chrome (recommended) or other modern browsers
- **No Server Required**: Runs entirely in the browser
- **No Dependencies**: All libraries are loaded from CDN