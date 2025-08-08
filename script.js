/**
 * PDF Masker - Web Application Version
 * Web application for drawing white masks on PDF files and saving them as masked PDFs
 */

class PDFMasker {
    constructor() {
        // PDF.js worker configuration
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

        // Application state
        this.currentPdf = null;
        this.currentPage = 1;
        this.totalPages = 1;
        this.originalFileName = null; // Store original file name
        this.masks = new Map(); // Manage masks per page
        this.viewports = new Map(); // Manage viewport information per page
        this.isDrawing = false;
        this.startPoint = null;
        this.selectedMask = null;
        this.isDragging = false;
        this.dragStartPoint = null;
        this.dragOriginalPosition = null;

        // DOM elements
        this.elements = {
            uploadArea: document.getElementById('uploadArea'),
            fileInput: document.getElementById('fileInput'),
            uploadBtn: document.getElementById('uploadBtn'),
            pdfContainer: document.getElementById('pdfContainer'),
            pdfCanvas: document.getElementById('pdfCanvas'),
            maskLayer: document.getElementById('maskLayer'),
            prevPage: document.getElementById('prevPage'),
            nextPage: document.getElementById('nextPage'),
            pageInfo: document.getElementById('pageInfo'),
            clearMasks: document.getElementById('clearMasks'),
            savePdf: document.getElementById('savePdf'),
            statusText: document.getElementById('statusText')
        };

        this.initializeEventListeners();
        this.updateStatus('Please upload a PDF file');
    }

    /**
     * Initialize event listeners
     */
    initializeEventListeners() {
        // File upload related
        this.elements.uploadBtn.addEventListener('click', () => this.elements.fileInput.click());
        this.elements.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));

        // Drag & drop
        this.elements.uploadArea.addEventListener('dragover', (e) => this.handleDragOver(e));
        this.elements.uploadArea.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        this.elements.uploadArea.addEventListener('drop', (e) => this.handleDrop(e));

        // PDF controls
        this.elements.prevPage.addEventListener('click', () => this.previousPage());
        this.elements.nextPage.addEventListener('click', () => this.nextPage());

        // Actions
        this.elements.clearMasks.addEventListener('click', () => this.clearAllMasks());
        this.elements.savePdf.addEventListener('click', () => this.savePDF());

        // Mask drawing related - handle events at document level
        document.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        document.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        document.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        document.addEventListener('dblclick', (e) => this.handleDoubleClick(e));

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyboard(e));
    }

    /**
     * File selection handling
     */
    async handleFileSelect(event) {
        const file = event.target.files[0];
        if (file && file.type === 'application/pdf') {
            await this.loadPDF(file);
        } else {
            this.updateStatus('Please select a PDF file');
        }
    }

    /**
     * Drag & drop handling
     */
    handleDragOver(event) {
        event.preventDefault();
        this.elements.uploadArea.classList.add('dragover');
    }

    handleDragLeave(event) {
        event.preventDefault();
        this.elements.uploadArea.classList.remove('dragover');
    }

    async handleDrop(event) {
        event.preventDefault();
        this.elements.uploadArea.classList.remove('dragover');

        const files = event.dataTransfer.files;
        if (files.length > 0 && files[0].type === 'application/pdf') {
            await this.loadPDF(files[0]);
        } else {
            this.updateStatus('Please drop a PDF file');
        }
    }

    /**
     * Load PDF file
     */
    async loadPDF(file) {
        try {
            this.updateStatus('Loading PDF file...');

            const arrayBuffer = await file.arrayBuffer();

            // Copy the original PDF file's ArrayBuffer to save (to prevent detached error)
            this.originalPdfBuffer = arrayBuffer.slice(0);

            // Store original file name
            this.originalFileName = file.name;

            this.currentPdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            this.totalPages = this.currentPdf.numPages;
            this.currentPage = 1;
            this.masks.clear();
            this.viewports.clear();

            // Update UI
            this.elements.uploadArea.style.display = 'none';
            this.elements.pdfContainer.style.display = 'block';
            this.updatePageInfo();

            await this.renderPage();
            this.updateStatus(`PDF file loaded (${this.totalPages} pages)`);

        } catch (error) {
            console.error('PDF loading error:', error);
            this.updateStatus('Failed to load PDF file');
        }
    }

    /**
     * Render page
     */
    async renderPage() {
        try {
            const page = await this.currentPdf.getPage(this.currentPage);
            const viewport = page.getViewport({ scale: 1.0 });

            // Save current viewport information (for coordinate conversion)
            this.currentViewport = viewport;
            this.viewports.set(this.currentPage, viewport);

            // Canvas setup
            const canvas = this.elements.pdfCanvas;
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            // Render PDF page
            await page.render({
                canvasContext: context,
                viewport: viewport
            }).promise;

            // Adjust mask layer size
            this.elements.maskLayer.style.width = viewport.width + 'px';
            this.elements.maskLayer.style.height = viewport.height + 'px';

            // Re-render existing masks
            this.renderMasks();

        } catch (error) {
            console.error('Page rendering error:', error);
            this.updateStatus('Failed to render page');
        }
    }

    /**
     * Mouse down event handler
     */
    handleMouseDown(event) {
        const pdfViewer = this.elements.pdfContainer.querySelector('.pdf-viewer');
        if (!pdfViewer || !pdfViewer.contains(event.target)) {
            return;
        }

        console.log('Mouse down:', event.target, event.target.classList);

        // Handle when mask element is clicked
        if (event.target.classList.contains('mask')) {
            console.log('Mask element clicked');
            event.preventDefault();
            event.stopPropagation();

            // Start dragging selected mask
            if (this.selectedMask === event.target) {
                console.log('Start dragging already selected mask');
                this.startDragging(event, event.target);
                return;
            } else {
                // Select new mask
                console.log('Select new mask');
                this.selectMask(event.target);
                return;
            }
        }

        // When mask layer or canvas is clicked
        if (event.target === this.elements.maskLayer || event.target === this.elements.pdfCanvas) {
            // If there's a selected mask, deselect it
            if (this.selectedMask) {
                this.selectedMask.classList.remove('selected');
                this.selectedMask = null;
                return;
            }

            // Start drawing new mask
            this.isDrawing = true;
            const rect = this.elements.pdfCanvas.getBoundingClientRect();
            const maskLayerRect = this.elements.maskLayer.getBoundingClientRect();

            // Calculate relative coordinates to mask layer
            this.startPoint = {
                x: event.clientX - maskLayerRect.left,
                y: event.clientY - maskLayerRect.top
            };

            // Create the temporary mask element and add it to the maskLayer
            this.tempMask = document.createElement('div');
            this.tempMask.className = 'mask';
            this.tempMask.style.left = this.startPoint.x + 'px';
            this.tempMask.style.top = this.startPoint.y + 'px';
            this.tempMask.style.width = '0px';
            this.tempMask.style.height = '0px';
            this.elements.maskLayer.appendChild(this.tempMask);

            document.body.style.cursor = 'crosshair';
            console.log('Drawing started:', this.startPoint);
        }
    }

    /**
     * Mouse move event handler
     */
    handleMouseMove(event) {
        // Handle mask drag movement
        if (this.isDragging && this.selectedMask) {
            this.handleDragMove(event);
            return;
        }

        // Handle mask drawing
        if (!this.isDrawing || !this.tempMask) return;

        const maskLayerRect = this.elements.maskLayer.getBoundingClientRect();
        const currentPoint = {
            x: event.clientX - maskLayerRect.left,
            y: event.clientY - maskLayerRect.top
        };

        const left = Math.min(this.startPoint.x, currentPoint.x);
        const top = Math.min(this.startPoint.y, currentPoint.y);
        const width = Math.abs(currentPoint.x - this.startPoint.x);
        const height = Math.abs(currentPoint.y - this.startPoint.y);

        // Update the temporary mask's position and size
        this.tempMask.style.left = left + 'px';
        this.tempMask.style.top = top + 'px';
        this.tempMask.style.width = width + 'px';
        this.tempMask.style.height = height + 'px';
    }

    /**
     * Mouse up event handler
     */
    handleMouseUp(event) {
        // Handle drag end
        if (this.isDragging) {
            this.stopDragging();
            return;
        }

        // Handle drawing end
        if (!this.isDrawing) return;

        this.isDrawing = false;

        // Restore cursor style
        document.body.style.cursor = 'default';

        if (this.tempMask) {
            const width = parseFloat(this.tempMask.style.width);
            const height = parseFloat(this.tempMask.style.height);

            // Minimum size check
            if (width > 5 && height > 5) {
                this.addMask(this.tempMask);
            } else {
                this.elements.maskLayer.removeChild(this.tempMask);
            }
            this.tempMask = null;
        }

        this.startPoint = null;
    }

    /**
     * Double click event handler
     */
    handleDoubleClick(event) {
        if (event.target.classList.contains('mask')) {
            event.preventDefault();
            event.stopPropagation();

            const maskId = event.target.dataset.maskId;
            if (maskId) {
                this.removeMask(maskId);
            }
        }
    }

    /**
     * Add mask
     */
    addMask(maskElement) {
        const maskId = Date.now() + Math.random();
        maskElement.id = `mask-${maskId}`;

        if (!this.masks.has(this.currentPage)) {
            this.masks.set(this.currentPage, []);
        }

        // Normalize the coordinates based on the canvas's current display size.
        const canvasRect = this.elements.pdfCanvas.getBoundingClientRect();
        const maskRect = maskElement.getBoundingClientRect();

        const normalizedX = (maskRect.left - canvasRect.left) / canvasRect.width;
        const normalizedY = (maskRect.top - canvasRect.top) / canvasRect.height;
        const normalizedWidth = maskRect.width / canvasRect.width;
        const normalizedHeight = maskRect.height / canvasRect.height;

        const maskData = {
            id: maskId,
            x: normalizedX,
            y: normalizedY,
            width: normalizedWidth,
            height: normalizedHeight,
        };

        this.masks.get(this.currentPage).push(maskData);

        // Set ID on mask element (for deletion)
        maskElement.dataset.maskId = maskId;

        // Add delete button
        this.addDeleteButton(maskElement);

        // Add right-click menu
        this.addContextMenu(maskElement);

        this.updateStatus(`Mask added (${this.masks.get(this.currentPage).length} total)`);
        console.log('Normalized mask coordinates saved:', { saved: maskData });
    }

    /**
     * Add delete button to mask
     */
    addDeleteButton(maskElement) {
        const deleteBtn = document.createElement('div');
        deleteBtn.className = 'mask-delete-btn';
        deleteBtn.innerHTML = '×';
        deleteBtn.title = 'Delete Mask';

        deleteBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const maskId = maskElement.dataset.maskId;
            this.removeMask(maskId);
        });

        maskElement.appendChild(deleteBtn);
    }

    /**
     * Add right-click menu to mask
     */
    addContextMenu(maskElement) {
        maskElement.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();

            // Remove existing context menu
            const existingMenu = document.querySelector('.context-menu');
            if (existingMenu) {
                existingMenu.remove();
            }

            // Create new context menu
            const contextMenu = document.createElement('div');
            contextMenu.className = 'context-menu';
            contextMenu.innerHTML = `
                <div class="context-menu-item" data-action="delete">
                    <span class="context-menu-icon">🗑️</span>
                    Delete Mask
                </div>
                <div class="context-menu-item" data-action="duplicate">
                    <span class="context-menu-icon">📋</span>
                    Duplicate Mask
                </div>
            `;

            // Set menu position
            contextMenu.style.left = e.pageX + 'px';
            contextMenu.style.top = e.pageY + 'px';

            // Menu item event listeners
            contextMenu.addEventListener('click', (e) => {
                const action = e.target.closest('.context-menu-item')?.dataset.action;
                if (action === 'delete') {
                    const maskId = maskElement.dataset.maskId;
                    this.removeMask(maskId);
                } else if (action === 'duplicate') {
                    this.duplicateMask(maskElement);
                }
                contextMenu.remove();
            });

            // Close menu when clicking outside
            document.addEventListener('click', () => contextMenu.remove(), { once: true });

            document.body.appendChild(contextMenu);
        });
    }

    /**
     * Duplicate mask
     */
    duplicateMask(maskElement) {
        const maskId = maskElement.dataset.maskId;
        const pageMasks = this.masks.get(this.currentPage);
        const originalMask = pageMasks.find(mask => mask.id === maskId);

        if (!originalMask) return;

        // Create new mask data (slightly offset position)
        const newMaskData = {
            id: Date.now() + Math.random(),
            x: originalMask.x + 0.05, // Offset 5% to the right
            y: originalMask.y + 0.05, // Offset 5% down
            width: originalMask.width,
            height: originalMask.height,
        };

        pageMasks.push(newMaskData);
        this.renderMasks();
        this.updateStatus(`Mask duplicated (${pageMasks.length} total)`);
    }

    /**
     * Select mask
     */
    selectMask(maskElement) {
        if (this.selectedMask) {
            this.selectedMask.classList.remove('selected');
        }
        this.selectedMask = maskElement;
        maskElement.classList.add('selected');
    }

    /**
     * Start dragging
     */
    startDragging(event, maskElement) {
        this.isDragging = true;
        this.dragStartPoint = {
            x: event.clientX,
            y: event.clientY
        };

        // Save current mask position
        const rect = maskElement.getBoundingClientRect();
        const canvasRect = this.elements.pdfCanvas.getBoundingClientRect();
        this.dragOriginalPosition = {
            left: rect.left - canvasRect.left,
            top: rect.top - canvasRect.top
        };

        // Visual feedback during dragging
        maskElement.classList.add('dragging');
        document.body.style.cursor = 'move';

        console.log('Dragging started:', this.dragStartPoint);
    }

    /**
     * Handle drag movement
     */
    handleDragMove(event) {
        if (!this.isDragging || !this.selectedMask) return;

        const deltaX = event.clientX - this.dragStartPoint.x;
        const deltaY = event.clientY - this.dragStartPoint.y;

        const newLeft = this.dragOriginalPosition.left + deltaX;
        const newTop = this.dragOriginalPosition.top + deltaY;

        // Constrain within canvas
        const canvasRect = this.elements.pdfCanvas.getBoundingClientRect();
        const maskRect = this.selectedMask.getBoundingClientRect();

        const maxLeft = canvasRect.width - maskRect.width;
        const maxTop = canvasRect.height - maskRect.height;

        const clampedLeft = Math.max(0, Math.min(newLeft, maxLeft));
        const clampedTop = Math.max(0, Math.min(newTop, maxTop));

        this.selectedMask.style.left = clampedLeft + 'px';
        this.selectedMask.style.top = clampedTop + 'px';
    }

    /**
     * Stop dragging
     */
    stopDragging() {
        if (!this.isDragging || !this.selectedMask) return;

        this.isDragging = false;
        this.selectedMask.classList.remove('dragging');
        document.body.style.cursor = 'default';

        // Update mask position
        this.updateMaskPosition(this.selectedMask);

        this.dragStartPoint = null;
        this.dragOriginalPosition = null;

        console.log('Dragging ended');
    }

    /**
     * Update mask position
     */
    updateMaskPosition(maskElement) {
        const maskId = maskElement.dataset.maskId;
        const pageMasks = this.masks.get(this.currentPage);

        if (!pageMasks) return;

        const maskData = pageMasks.find(mask => mask.id === maskId);
        if (!maskData) return;

        // Normalize and save new position
        const canvasRect = this.elements.pdfCanvas.getBoundingClientRect();
        const maskRect = maskElement.getBoundingClientRect();

        const normalizedX = (maskRect.left - canvasRect.left) / canvasRect.width;
        const normalizedY = (maskRect.top - canvasRect.top) / canvasRect.height;

        maskData.x = normalizedX;
        maskData.y = normalizedY;

        console.log('Mask position updated:', { id: maskId, x: normalizedX, y: normalizedY });
    }

    /**
     * Remove mask
     */
    removeMask(maskId) {
        // Search for mask element using dataset ID
        const maskElements = this.elements.maskLayer.querySelectorAll('.mask');
        let maskElement = null;

        for (const element of maskElements) {
            if (element.dataset.maskId === maskId) {
                maskElement = element;
                break;
            }
        }

        if (maskElement) {
            this.elements.maskLayer.removeChild(maskElement);
        }

        const pageMasks = this.masks.get(this.currentPage);
        if (pageMasks) {
            const index = pageMasks.findIndex(mask => mask.id === maskId);
            if (index > -1) {
                pageMasks.splice(index, 1);
            }
        }

        if (this.selectedMask && this.selectedMask.dataset.maskId === maskId) {
            this.selectedMask = null;
        }

        this.updateStatus(`Mask deleted (${this.masks.get(this.currentPage)?.length || 0} remaining)`);
    }

    /**
     * Re-render existing masks
     */
    renderMasks() {
        this.elements.maskLayer.innerHTML = '';
        const pageMasks = this.masks.get(this.currentPage);
        if (!pageMasks) return;

        const canvasRect = this.elements.pdfCanvas.getBoundingClientRect();

        pageMasks.forEach(maskData => {
            const maskElement = document.createElement('div');
            maskElement.className = 'mask';
            maskElement.id = `mask-${maskData.id}`;

            // De-normalize the stored ratios to calculate display pixels
            const displayLeft = maskData.x * canvasRect.width;
            const displayTop = maskData.y * canvasRect.height;
            const displayWidth = maskData.width * canvasRect.width;
            const displayHeight = maskData.height * canvasRect.height;

            maskElement.style.position = 'absolute';
            maskElement.style.left = `${displayLeft}px`;
            maskElement.style.top = `${displayTop}px`;
            maskElement.style.width = `${displayWidth}px`;
            maskElement.style.height = `${displayHeight}px`;

            // The mask layer is the positioning parent, so coordinates are relative to it
            this.elements.maskLayer.appendChild(maskElement);

            // Set ID on mask element (for deletion)
            maskElement.dataset.maskId = maskData.id;

            // Add delete button
            this.addDeleteButton(maskElement);

            // Add right-click menu
            this.addContextMenu(maskElement);
        });
    }

    /**
     * Page navigation
     */
    async previousPage() {
        if (this.currentPage > 1) {
            this.currentPage--;
            this.updatePageInfo();
            await this.renderPage();
        }
    }

    async nextPage() {
        if (this.currentPage < this.totalPages) {
            this.currentPage++;
            this.updatePageInfo();
            await this.renderPage();
        }
    }

    /**
     * Clear all masks
     */
    clearAllMasks() {
        if (confirm('Delete all masks?')) {
            this.masks.clear();
            this.elements.maskLayer.innerHTML = '';
            this.selectedMask = null;
            this.updateStatus('All masks deleted');
        }
    }

    /**
     * Save PDF
     */
    async savePDF() {
        try {
            this.updateStatus('Generating PDF...');

            const { PDFDocument, rgb } = PDFLib;
            const originalPdfBuffer = await this.getOriginalPdfBuffer();
            const pdfDoc = await PDFDocument.load(originalPdfBuffer);

            // Process each page that has masks
            const pagesWithMasks = Array.from(this.masks.keys());
            for (const pageNum of pagesWithMasks) {
                this.updateStatus(`Processing page ${pageNum}/${this.totalPages}...`);

                const pageMasks = this.masks.get(pageNum);
                if (!pageMasks || pageMasks.length === 0) {
                    continue;
                }

                const pdfLibPage = pdfDoc.getPage(pageNum - 1); // pdf-lib is 0-indexed
                const { width: pageWidth, height: pageHeight } = pdfLibPage.getSize();

                pageMasks.forEach(mask => {
                    // De-normalize the stored ratios using the actual PDF page dimensions
                    const pdfX = mask.x * pageWidth;
                    const pdfWidth = mask.width * pageWidth;
                    const pdfHeight = mask.height * pageHeight;
                    // Invert Y-axis for pdf-lib (origin is bottom-left)
                    const pdfY = pageHeight - (mask.y * pageHeight) - pdfHeight;

                    if (pdfWidth > 0 && pdfHeight > 0) {
                        pdfLibPage.drawRectangle({
                            x: pdfX,
                            y: pdfY,
                            width: pdfWidth,
                            height: pdfHeight,
                            color: rgb(1, 1, 1), // White
                            opacity: 1,
                        });
                        console.log('Mask drawn to PDF:', { pageNum, pdfX, pdfY, pdfWidth, pdfHeight });
                    } else {
                        console.warn('Skipping mask with zero or negative size:', { pageNum, mask });
                    }
                });
            }

            const pdfBytes = await pdfDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;

            // Generate filename: original name + _edited
            let filename = 'masked-pdf.pdf'; // fallback
            if (this.originalFileName) {
                const nameWithoutExt = this.originalFileName.replace(/\.pdf$/i, '');
                filename = `${nameWithoutExt}_edited.pdf`;
            }
            link.download = filename;

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            this.updateStatus('PDF saved successfully');

        } catch (error) {
            console.error('PDF save error:', error);
            this.updateStatus('Failed to save PDF. Check console for details.');
        }
    }

    /**
     * Get original PDF file's ArrayBuffer
     */
    async getOriginalPdfBuffer() {
        try {
            // Use saved ArrayBuffer if available
            if (this.originalPdfBuffer) {
                return this.originalPdfBuffer;
            }

            // Re-read from file input
            const fileInput = this.elements.fileInput;
            if (fileInput.files && fileInput.files[0]) {
                const arrayBuffer = await fileInput.files[0].arrayBuffer();
                return arrayBuffer;
            }

            throw new Error('Original PDF file not found');
        } catch (error) {
            console.error('ArrayBuffer retrieval error:', error);
            throw error;
        }
    }

    /**
     * Image-based PDF save (alternative method)
     */
    async savePDFAsImage() {
        try {
            this.updateStatus('Generating PDF as image...');

            // Use jsPDF to generate PDF
            const { jsPDF } = window.jspdf;
            let pdf = null;

            // Process each page
            for (let pageNum = 1; pageNum <= this.totalPages; pageNum++) {
                // Get PDF page
                const page = await this.currentPdf.getPage(pageNum);
                const viewport = page.getViewport({ scale: 1.0 });

                // Get page dimensions (in points)
                const pageWidth = viewport.width;
                const pageHeight = viewport.height;

                // Initialize PDF on first page
                if (pageNum === 1) {
                    // Set page size dynamically
                    const pageSize = [pageWidth, pageHeight];
                    pdf = new jsPDF({
                        orientation: pageWidth > pageHeight ? 'landscape' : 'portrait',
                        unit: 'pt',
                        format: pageSize
                    });
                } else {
                    // Create additional page
                    pdf.addPage([pageWidth, pageHeight]);
                }

                // Render to canvas at high resolution (scale 2.0 for high quality)
                const scale = 2.0;
                const scaledViewport = page.getViewport({ scale: scale });

                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');
                canvas.height = scaledViewport.height;
                canvas.width = scaledViewport.width;

                // High quality rendering settings
                context.imageSmoothingEnabled = true;
                context.imageSmoothingQuality = 'high';

                await page.render({
                    canvasContext: context,
                    viewport: scaledViewport
                }).promise;

                // Draw masks (adjusted for scale)
                const pageMasks = this.masks.get(pageNum);
                if (pageMasks) {
                    pageMasks.forEach(mask => {
                        context.fillStyle = 'white';
                        context.fillRect(
                            mask.left * scale,
                            mask.top * scale,
                            mask.width * scale,
                            mask.height * scale
                        );
                    });
                }

                // Add canvas to PDF (at original size)
                const imgData = canvas.toDataURL('image/png', 1.0);
                pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight);

                this.updateStatus(`Processing page ${pageNum}/${this.totalPages}...`);
            }

            // Download PDF
            let filename = 'masked-pdf-image.pdf'; // fallback
            if (this.originalFileName) {
                const nameWithoutExt = this.originalFileName.replace(/\.pdf$/i, '');
                filename = `${nameWithoutExt}_edited.pdf`;
            }
            pdf.save(filename);

            this.updateStatus('PDF saved (image-based)');

        } catch (error) {
            console.error('PDF save error:', error);
            this.updateStatus('Failed to save PDF');
        }
    }

    /**
     * Keyboard shortcuts
     */
    handleKeyboard(event) {
        switch (event.key) {
            case 'ArrowLeft':
                if (event.ctrlKey) {
                    event.preventDefault();
                    this.previousPage();
                } else if (this.selectedMask && !this.isDragging) {
                    event.preventDefault();
                    this.moveSelectedMask(-5, 0);
                }
                break;
            case 'ArrowRight':
                if (event.ctrlKey) {
                    event.preventDefault();
                    this.nextPage();
                } else if (this.selectedMask && !this.isDragging) {
                    event.preventDefault();
                    this.moveSelectedMask(5, 0);
                }
                break;
            case 'ArrowUp':
                if (this.selectedMask && !this.isDragging) {
                    event.preventDefault();
                    this.moveSelectedMask(0, -5);
                }
                break;
            case 'ArrowDown':
                if (this.selectedMask && !this.isDragging) {
                    event.preventDefault();
                    this.moveSelectedMask(0, 5);
                }
                break;
            case 'Delete':
                if (this.selectedMask) {
                    const maskId = this.selectedMask.dataset.maskId;
                    this.removeMask(maskId);
                }
                break;
            case 'Escape':
                if (this.selectedMask) {
                    this.selectedMask.classList.remove('selected');
                    this.selectedMask = null;
                }
                break;
        }
    }

    /**
     * Move selected mask (for keyboard)
     */
    moveSelectedMask(deltaX, deltaY) {
        if (!this.selectedMask) return;

        const currentLeft = parseFloat(this.selectedMask.style.left) || 0;
        const currentTop = parseFloat(this.selectedMask.style.top) || 0;

        const newLeft = currentLeft + deltaX;
        const newTop = currentTop + deltaY;

        // Constrain within canvas
        const canvasRect = this.elements.pdfCanvas.getBoundingClientRect();
        const maskRect = this.selectedMask.getBoundingClientRect();

        const maxLeft = canvasRect.width - maskRect.width;
        const maxTop = canvasRect.height - maskRect.height;

        const clampedLeft = Math.max(0, Math.min(newLeft, maxLeft));
        const clampedTop = Math.max(0, Math.min(newTop, maxTop));

        this.selectedMask.style.left = clampedLeft + 'px';
        this.selectedMask.style.top = clampedTop + 'px';

        // Update position
        this.updateMaskPosition(this.selectedMask);
    }

    /**
     * UI update methods
     */
    updatePageInfo() {
        this.elements.pageInfo.textContent = `Page ${this.currentPage} / ${this.totalPages}`;
        this.elements.prevPage.disabled = this.currentPage <= 1;
        this.elements.nextPage.disabled = this.currentPage >= this.totalPages;
    }

    updateStatus(message) {
        this.elements.statusText.textContent = message;
    }
}

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    new PDFMasker();
}); 