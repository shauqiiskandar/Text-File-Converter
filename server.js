const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const upload = multer({ dest: 'uploads/' });

app.use(express.static('public'));
app.use(express.json());

const SUPPORTED_INPUT = ['.pdf', '.docx', '.md', '.txt'];
const SUPPORTED_OUTPUT = ['docx', 'md', 'txt', 'html', 'pdf'];

app.get('/api/formats', (req, res) => {
  res.json({ input: SUPPORTED_INPUT, output: SUPPORTED_OUTPUT });
});

app.post('/api/convert', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const ext = path.extname(req.file.originalname).toLowerCase();
    const outputFormat = req.body.format;

    if (!SUPPORTED_INPUT.includes(ext)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Unsupported input format' });
    }

    if (!SUPPORTED_OUTPUT.includes(outputFormat)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Unsupported output format' });
    }

    let text = await extractText(req.file.path, ext);

    const converted = await convertText(text, outputFormat, req.file.originalname);

    res.setHeader('Content-Type', getContentType(outputFormat));
    res.setHeader('Content-Disposition', `attachment; filename="${getOutputFilename(req.file.originalname, outputFormat)}"`);
    res.send(converted);

    fs.unlinkSync(req.file.path);
  } catch (err) {
    console.error(err);
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

async function extractText(filePath, ext) {
  switch (ext) {
    case '.txt':
      return fs.readFileSync(filePath, 'utf-8');
    case '.md':
      return fs.readFileSync(filePath, 'utf-8');
    case '.pdf':
      const pdf = require('pdf-parse');
      const data = await pdf(fs.readFileSync(filePath));
      return data.text;
    case '.docx':
      return await extractDocxWithHeadings(filePath);
    default:
      throw new Error('Unsupported format');
  }
}

async function extractDocxWithHeadings(filePath) {
  const JSZip = require('jszip');
  const buffer = fs.readFileSync(filePath);
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file('word/document.xml').async('string');
  const bodyMatch = documentXml.match(/<w:body[^>]*>([\s\S]*?)<\/w:body>/);

  if (!bodyMatch) return '';

  // Extract styles definitions for reference
  const stylesXml = await zip.file('word/styles.xml').async('string');
  const headingSizes = [];
  const headingMatches = stylesXml.matchAll(/<w:style[^>]*w:styleId="Heading(\d+)"[^>]*>[\s\S]*?<w:rPr>[\s\S]*?<w:sz w:val="(\d+)"/g);
  for (const match of headingMatches) {
    headingSizes[parseInt(match[1])] = parseInt(match[2]) / 2; // Convert half-points to points
  }

  const bodyXml = bodyMatch[1];
  const paragraphs = bodyXml.split(/<w:p[ />]/);
  let result = '';
  let inList = false;

  for (const paraXml of paragraphs) {
    const textMatches = paraXml.match(/<w:t[^>]*>([^<]*)<\/w:t>/g);
    if (!textMatches) continue;

    const text = textMatches.map(m => m.replace(/<[^>]*>/g, '')).join('').trim();
    if (!text) continue;

    let headingLevel = 0;

    // Check for explicit Heading style
    const headingMatch = paraXml.match(/<w:pStyle[^>]*w:val="Heading(\d+)"/);
    if (headingMatch) {
      headingLevel = parseInt(headingMatch[1]);
    } else {
      // Check for bold + larger font (likely a heading)
      const isBold = paraXml.includes('<w:b/>') || paraXml.includes('<w:b w:val="1"/>');
      const fontSizeMatch = paraXml.match(/<w:sz[^>]*w:val="(\d+)"/);
      const fontSize = fontSizeMatch ? parseInt(fontSizeMatch[1]) / 2 : 0;

      // Heuristic: bold + font size >= 16pt or bold alone on short text (likely heading)
      const isShortTitle = text.length < 50 && !text.includes('.');
      if (isBold && (fontSize >= 12 || (fontSize >= 10 && isShortTitle))) {
        // Determine heading level based on font size vs known heading sizes
        if (fontSize >= 28) headingLevel = 1;
        else if (fontSize >= 22) headingLevel = 2;
        else if (fontSize >= 16) headingLevel = 3;
        else headingLevel = 4;
      }
    }

    if (headingLevel > 0) {
      if (inList) { result += '\n'; inList = false; }
      result += '#'.repeat(Math.min(headingLevel, 6)) + ' ' + text + '\n\n';
    } else if (text.startsWith('- ') || text.startsWith('• ') || paraXml.includes('<w:numFmt')) {
      if (!inList) { result += '\n'; inList = true; }
      result += (text.startsWith('-') ? text : '- ' + text) + '\n';
    } else {
      if (inList) { result += '\n'; inList = false; }
      result += text + '\n\n';
    }
  }

  return result;
}

async function convertText(text, format, originalName) {
  const baseName = path.basename(originalName, path.extname(originalName));

  switch (format) {
    case 'txt':
      return text;
    case 'md':
      return text;
    case 'html':
      const marked = require('marked');
      return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${baseName}</title></head>
<body>${marked.parse(text)}</body>
</html>`;
    case 'docx':
      const { Document, Packer, Paragraph, TextRun } = require('docx');
      const paragraphs = text.split('\n').filter(p => p.trim()).map(line =>
        new Paragraph({ children: [new TextRun({ text: line })] })
      );
      const doc = new Document({ sections: [{ children: paragraphs }] });
      return await Packer.toBuffer(doc);
    case 'pdf':
      const PDFDocument = require('pdfkit');
      return new Promise((resolve, reject) => {
        const doc = new PDFDocument();
        const chunks = [];
        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        // Handle markdown headers
        const lines = text.split('\n');
        for (const line of lines) {
          const headerMatch = line.match(/^(#{1,6})\s+(.+)/);
          if (headerMatch) {
            const level = headerMatch[1].length;
            const fontSize = 24 - (level - 1) * 4;
            doc.fontSize(fontSize).text(headerMatch[2], { continued: false });
          } else if (line.startsWith('- ')) {
            doc.fontSize(12).listItem(line.slice(2), { bullet: { code: '2022' } });
          } else if (line.trim()) {
            doc.fontSize(12).text(line, { continued: false });
          } else {
            doc.moveDown();
          }
        }
        doc.end();
      });
    default:
      throw new Error('Unsupported format');
  }
}

function getContentType(format) {
  switch (format) {
    case 'docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'html': return 'text/html';
    case 'pdf': return 'application/pdf';
    case 'md': return 'text/markdown';
    default: return 'text/plain';
  }
}

function getOutputFilename(originalName, format) {
  const base = path.basename(originalName, path.extname(originalName));
  return `${base}.${format}`;
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));