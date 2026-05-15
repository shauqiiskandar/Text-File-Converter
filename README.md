# Text File Converter

Browser-based file converter that transforms documents between formats with a clean drag-and-drop interface.

## Features

### Input Formats
- **PDF** (.pdf) - Extracts text from PDF documents
- **Word** (.docx) - Parses Word documents with heading detection
- **Markdown** (.md) - Reads markdown files
- **Plain Text** (.txt) - Reads plain text files

### Output Formats
- **Word** (.docx) - Generates Word documents
- **Markdown** (.md) - Converts to markdown
- **Plain Text** (.txt) - Outputs plain text
- **HTML** (.html) - Renders as HTML
- **PDF** (.pdf) - Generates PDF documents

### Smart Features
- Drag-and-drop or click-to-browse upload
- Heading detection from Word docs (by style or bold+font-size)
- Live preview of converted text in browser
- Real-time format selector

## Setup

```bash
npm install
npm start
```

Open http://localhost:3001

## Usage

1. Upload file via drag-drop or browse
2. Select output format from dropdown
3. Click Convert
4. Preview appears in download zone
5. Click Download to save

## License

MIT License