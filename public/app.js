const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const browseBtn = document.getElementById('browse-btn');
const fileInfo = document.getElementById('file-info');
const filename = document.getElementById('filename');
const convertBtn = document.getElementById('convert-btn');
const outputFormat = document.getElementById('output-format');
const downloadZone = document.getElementById('download-zone');
const downloadLink = document.getElementById('download-link');
const filePreview = document.getElementById('file-preview');

let selectedFile = null;

browseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  fileInput.click();
});

dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const files = e.dataTransfer.files;
  if (files.length > 0) {
    handleFile(files[0]);
  }
});

fileInput.addEventListener('change', () => {
  if (fileInput.files.length > 0) {
    handleFile(fileInput.files[0]);
  }
});

function handleFile(file) {
  const validExtensions = ['.pdf', '.docx', '.md', '.txt'];
  const ext = '.' + file.name.split('.').pop().toLowerCase();

  if (!validExtensions.includes(ext)) {
    alert('Unsupported file format. Please upload PDF, DOCX, MD, or TXT.');
    return;
  }

  selectedFile = file;
  filename.textContent = file.name;
  fileInfo.classList.remove('hidden');
  convertBtn.disabled = false;
}

convertBtn.addEventListener('click', async () => {
  if (!selectedFile) return;

  convertBtn.disabled = true;
  convertBtn.textContent = 'Converting...';

  const formData = new FormData();
  formData.append('file', selectedFile);
  formData.append('format', outputFormat.value);

  try {
    const response = await fetch('/api/convert', {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Conversion failed');
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);

    const baseName = selectedFile.name.replace(/\.[^/.]+$/, '');
    const outputExt = outputFormat.value;
    const outputFilename = `${baseName}.${outputExt}`;

    downloadLink.href = url;
    downloadLink.download = outputFilename;
    downloadLink.textContent = `Download ${outputFilename}`;
    downloadLink.classList.remove('hidden');

    // Show preview for text formats
    const textFormats = ['md', 'txt', 'html'];
    if (textFormats.includes(outputExt)) {
      const text = await blob.text();
      filePreview.textContent = text.length > 2000 ? text.slice(0, 2000) + '\n\n... (truncated, download to see full)' : text;
      downloadZone.classList.add('has-preview');
    } else {
      filePreview.textContent = `Converted to ${outputExt.toUpperCase()}: ${outputFilename}\n\nClick download to save.`;
      downloadZone.classList.remove('has-preview');
    }

  } catch (err) {
    alert('Error: ' + err.message);
  } finally {
    convertBtn.disabled = false;
    convertBtn.textContent = 'Convert';
  }
});

downloadLink.addEventListener('click', () => {
  setTimeout(() => {
    URL.revokeObjectURL(downloadLink.href);
  }, 1000);
});