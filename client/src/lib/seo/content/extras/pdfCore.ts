// FAQs and limits for the PDF, Office, viewer, security and AI tools (SEO
// phase A, docs/SEO_PLAN.md). Merged into each tool's page content by
// toolContent.ts: questions are added after the tool's own, limits likewise.
// Every answer is about that tool's own behaviour; nothing is boilerplate.
import type { ToolExtra } from "./types";

const OCR_FIRST = "Scanned pages are pictures with no text in them. Run OCR PDF first, then use this tool on the result.";

export const PDF_CORE_EXTRAS: Record<string, ToolExtra> = {
  // Viewers and Office
  "document-viewer": {
    faq: [
      ["Which files can the document viewer open?", "PDF, Word (.docx, .doc, .odt, .rtf), Excel (.xlsx, .xls, .ods, .csv), PowerPoint (.pptx, .ppt, .odp), images including HEIC and TIFF, emails (.eml, .msg), ZIP, EPUB, JSON, XML, Markdown and plain text."],
      ["Do I need Microsoft Office to open these files?", "No. The viewer reads the files itself in your browser. Only the old binary .doc, .xls and .ppt formats are first converted on our server."],
    ],
  },
  "word-editor": {
    faq: [
      ["Can I edit a Word document without Microsoft Word?", "Yes. Open the .docx here, edit the text, tables and images, and download it again as Word or as a PDF."],
      ["Is my document uploaded?", "A .docx is opened and edited in your browser. Only old .doc, .odt and .rtf files are converted on our server when you open them, and deleted straight after."],
    ],
  },
  "excel-editor": {
    faq: [
      ["Can I open and edit an Excel file online for free?", "Yes. Open an .xlsx or CSV, change cells and formulas across several sheets, and save it as .xlsx, CSV or PDF. No account is needed."],
      ["Do Excel formulas work?", "Hundreds of common Excel formulas work, such as SUM, IF, VLOOKUP and dates. Charts, pivot tables and macros aren't supported."],
    ],
  },
  "powerpoint-editor": {
    faq: [
      ["Can I edit a PowerPoint without PowerPoint?", "Yes. Change text, shapes, images and tables, add speaker notes and present full screen, then download a .pptx or PDF."],
      ["Will my animations be kept?", "Animations, transitions and embedded videos aren't edited or played here. Use the desktop app for those."],
    ],
  },
  "office-converter": {
    faq: [
      ["Which conversions does the Office converter do?", "Word to and from ODT, RTF, text and Word 97 (.doc); Excel to and from ODS, CSV and Excel 97 (.xls); PowerPoint to and from ODP and PowerPoint 97 (.ppt)."],
      ["How big can the files be?", "Up to 200 MB each. They're converted on our server with LibreOffice and deleted as soon as the result is ready."],
    ],
  },
  "resume-builder": {
    faq: [
      ["Is this resume builder free with no watermark?", "Yes. Download the resume as PDF and as an editable Word file, with no account and no watermark."],
      ["Will my resume pass an ATS?", "The layouts are built for applicant tracking systems: one column, standard headings and real text, no tables or pictures. Check it against a job with the ATS resume checker."],
    ],
  },
  "markdown-editor": {
    faq: [
      ["Where are my notes saved?", "In your browser's storage on this device, as you type. Nothing goes to a server, so export a copy if you'll need it on another device."],
      ["Can I export Markdown to Word or PDF?", "Yes: download as .md, .docx, PDF or HTML, with headings, lists, tables and code kept."],
    ],
    limits: ["Notes live in this browser only; clearing the browser's data deletes them, so export anything you want to keep."],
  },
  "unicode-to-krutidev": {
    faq: [
      ["What is Kruti Dev?", "Kruti Dev 010 is an old Hindi font that maps Hindi letters onto English keys. Many government offices and typing tests still use it, so text has to be converted for it to show correctly."],
      ["How do I use the converted text?", "Copy it into Word or another program and set the font to Kruti Dev 010. In any other font it looks like random English letters."],
    ],
    limits: ["The output only looks like Hindi in the Kruti Dev 010 font, which must be installed on the computer."],
  },
  "krutidev-to-unicode": {
    faq: [
      ["Why does my Hindi text show as letters like “Hkkjr”?", "It was typed in the Kruti Dev font, which stores English letters and draws them as Hindi. Without the font you see the letters. Converting turns it into real Unicode Hindi."],
      ["Where can I use the converted text?", "Anywhere: email, WhatsApp, websites, Google Docs and search. Unicode Hindi shows in any Hindi font, such as Mangal."],
    ],
    limits: ["Text typed in other legacy fonts, such as Chanakya or Shusha, uses a different mapping and won't convert correctly."],
  },

  // Organize
  "organize-pdf": {
    faq: [
      ["How do I rearrange pages in a PDF?", "Open the PDF, drag the page thumbnails into the order you want, rotate or delete any, and save. You can add pages from other PDFs too."],
      ["Does reordering lose quality?", "No. Pages are copied into the new file exactly as they are; nothing is re-rendered."],
    ],
    limits: ["Very long PDFs (hundreds of pages) take a while to show every thumbnail; Extract pages is quicker if you only need a few."],
  },
  "rotate-pdf": {
    faq: [
      ["Will the rotation stay when I open the PDF elsewhere?", "Yes. The rotation is saved in the file, so it opens the right way up in every reader and on every device."],
      ["Can I rotate only some pages?", "Yes. Pick the pages to turn; the rest stay as they are."],
    ],
  },
  "alternate-mix": {
    faq: [
      ["How do I combine front and back scans into one PDF?", "Scan all the fronts into one PDF and all the backs into another, open both here, and tick Reverse for the backs if you fed the stack upside down. The pages are interleaved 1, 2, 3, 4…"],
      ["Can I mix more than two files?", "Yes. Pages are taken one from each file in turn, for any number of files."],
    ],
    limits: ["If the files have different page counts, the extra pages of the longer file go at the end."],
  },
  "pages-per-sheet": {
    faq: [
      ["How do I print several PDF pages on one sheet?", "Choose 2, 4, 6, 9 or 16 pages per sheet and download the new PDF. It prints that way on any printer, without changing printer settings."],
      ["Does it keep the text sharp?", "Yes. Pages are scaled as vectors, so text stays sharp, just smaller."],
    ],
    limits: ["With 9 or 16 pages per sheet, ordinary text becomes too small to read on paper."],
  },
  "flip-pdf": {
    faq: [["What's the difference between flipping and rotating?", "Rotating turns the page; flipping mirrors it, so text reads backwards. Iron-on transfer paper and some printing methods need a mirrored page."]],
  },
  "split-in-half": {
    faq: [
      ["How do I split a scanned book spread into single pages?", "Open the PDF and choose a vertical cut: each page becomes a left page and a right page, in reading order."],
      ["Does it work for right-to-left books?", "Yes. Choose right-to-left order so the right half comes first."],
    ],
    limits: ["The cut is made exactly in the middle; spreads scanned off-centre may need cropping afterwards."],
  },
  "split-by-size": {
    faq: [
      ["How do I split a PDF to meet an email or portal size limit?", "Enter the limit, such as 10 MB, and the PDF is cut into as many parts as needed, each under it, in page order."],
      ["Should I compress first?", "If the parts are many, yes: Compress PDF first often gets the whole file under the limit, or leaves fewer parts."],
    ],
  },
  "split-by-bookmarks": {
    faq: [["How are the files named?", "After their bookmarks, such as “Chapter 3 – Results.pdf”, so you can tell the parts apart straight away."]],
  },
  "split-by-text": {
    faq: [["What phrase should I use?", "Something that appears once at the top of each document's first page, such as “Invoice No.” or “Account statement”. Every page containing it starts a new file."]],
  },
  "split-by-separator": {
    faq: [["How do I separate a scanned stack into documents?", "Put a blank sheet, or one with a QR code, between documents before scanning. Open the single scan here and each separator starts a new PDF."]],
  },
  "pdf-to-zip": {
    faq: [["Does zipping make PDFs smaller?", "Hardly: PDFs are already compressed. A ZIP is for sending many files as one. To make them smaller, use Compress PDF."]],
  },
  "extract-pdf-pages": {
    faq: [
      ["How do I save only some pages of a PDF?", "Type the pages you want, such as 1-3, 7, 10-12. They're saved into a new PDF in that order, or as one PDF per page."],
      ["Is this the same as splitting?", "Close: Split PDF cuts the whole document into parts, while Extract takes only the pages you list and ignores the rest."],
    ],
    limits: ["Links that point to pages you didn't extract stop working in the new file."],
  },
  "add-blank-pages": {
    faq: [["How do I add a blank page to a PDF?", "Choose where: at the start, at the end, after a given page, or after every page. The blank pages match the size of the page next to them."]],
    limits: ["Blank pages are empty; to add text to them, open the result in Edit PDF."],
  },
  "reverse-pdf": {
    faq: [["Why would I reverse a PDF?", "Scanners that feed the last page first, and printers that stack face up, leave documents backwards. Reversing puts page 1 first again."]],
    limits: ["Bookmarks keep pointing at the right pages, but a printed table of contents won't match the new order."],
  },
  "poster-pdf": {
    faq: [["How do I print a large poster on A4 paper?", "Choose how many sheets across and down, print the PDF at 100% size, trim the borders and tape the sheets together using the overlap strips."]],
  },
  "pdf-duplicate": {
    faq: [["How do I make several copies of a page in one PDF?", "Choose how many copies and whether each page repeats (1, 1, 2, 2) or the whole document repeats (1, 2, 1, 2)."]],
    limits: ["Copies make the file bigger; images are shared between copies where possible, so the growth is usually small."],
  },
  "pdf-extract-odd-even": {
    faq: [["How do I print double-sided on a single-sided printer?", "Print the odd pages, put the stack back in the tray, then print the even pages (reversed if your printer needs it)."]],
    limits: ["For an odd number of pages, the last sheet has no back; take it out before printing the even pages, or add a blank page."],
  },
  "pdf-presentation": {
    faq: [["Can I present a PDF like a slide show?", "Yes. Open it, go full screen and use the arrow keys or a clicker. There's a timer and a preview of the next slide."]],
    limits: ["Animations and videos from the original slides don't exist in the PDF, so they can't be played."],
  },

  // Optimize
  "repair-pdf": {
    faq: [
      ["How do I fix a PDF that won't open?", "Open it here: the tool rebuilds the file's index from whatever can still be read and saves a fresh PDF with every page it recovered."],
      ["Can every damaged PDF be repaired?", "No. If the page data itself is missing, for example in a download cut off halfway, those pages can't be brought back."],
    ],
  },
  "gst-filing-prep": {
    faq: [
      ["What's the file size limit on the GST portal?", "Uploads on the GST portal are usually limited to a few MB per file, and the limit differs between forms. Pick the limit the form shows; every part this tool makes stays under it."],
      ["Will the documents still be readable?", "Compression keeps text sharp and reduces image detail only as much as needed; splitting changes nothing on the pages."],
    ],
    limits: ["A single page bigger than the limit on its own can't be split further; scan it again at a lower resolution."],
  },
  "remove-blank-pages": {
    faq: [["How does it decide a page is blank?", "It looks at each page as an image and counts the marks on it, ignoring dust and paper tint. You see the pages it will remove before you download."]],
  },
  "deskew-pdf": {
    faq: [["How do I straighten a crooked scanned PDF?", "Open it here. Each page's tilt is measured from its lines of text and corrected; straight pages are left alone."]],
  },
  "trim-pdf-margins": {
    faq: [["Is this the same as cropping?", "It's automatic cropping: the content of each page is found for you and only the empty margin around it is cut."]],
  },
  "resize-pdf-pages": {
    faq: [["How do I change a PDF from Letter to A4?", "Choose A4. Each page is scaled to fit and centred, keeping its proportions, so nothing is cut off."]],
  },
  "grayscale-pdf": {
    faq: [["Will a grayscale PDF be smaller?", "Usually a little. If the goal is a smaller file, Compress PDF does more and keeps the text selectable."]],
  },
  "web-optimize-pdf": {
    faq: [["What is Fast Web View?", "It's Adobe's name for a linearized PDF: the file is arranged so a browser can show page 1 while the rest is still downloading."]],
  },
  "enhance-scan": {
    faq: [["How do I make a phone photo of a document look scanned?", "Open it here: shadows are evened out, the paper turns white and the text dark. Choose black and white for the crispest copy."]],
  },
  "pdf-size-analyzer": {
    faq: [["Why is my PDF so big?", "Usually high-resolution images, sometimes embedded fonts or attachments. This shows how much space each takes, so you know what compressing will gain."]],
    limits: ["It shows where the space goes but doesn't change the file; use Compress PDF for that."],
  },
  "pdf-structure": {
    faq: [["Can a PDF contain a virus?", "A PDF can contain scripts and attached files. This shows whether it does. To strip them, use Sanitize PDF."]],
    limits: ["It reports what the file contains; it isn't an antivirus and can't judge whether a script is harmful."],
  },
  "pdf-page-counter": {
    faq: [["How do I count the pages of many PDFs at once?", "Open them all: you get each file's page count, the total and the average, and can download the list as CSV."]],
    limits: ["Password-protected PDFs can't be counted until they're unlocked."],
  },
  "pdf-page-dimensions": {
    faq: [["How do I check if a PDF is A4?", "Open it here: each page's size is shown in millimetres and inches with its paper name, such as A4 or Letter."]],
    limits: ["Sizes are the visible page area; a page cropped in the PDF shows its cropped size."],
  },
  "pdf-version": {
    faq: [["How do I check a PDF's version?", "Open it here: the version (such as 1.7 or 2.0), any PDF/A or PDF/X claim and the software that made it are shown."]],
  },
  "pdf-fonts": {
    faq: [["Why should fonts be embedded?", "A font that isn't embedded is replaced on computers and printers that don't have it, which can change the layout. Print shops and PDF/A require embedded fonts."]],
    limits: ["It lists the fonts; to embed missing ones, convert with PDF to PDF/A or export again from the original app."],
  },
  "pdf-color-space": {
    faq: [["How do I check if a PDF is CMYK?", "Open it here: it lists the colour spaces used on each page (RGB, CMYK, grey, spot colours) and the print profile, if there is one."]],
    limits: ["It reports colours but doesn't convert them; your design app or print shop does that."],
  },
  "pdf-word-counter": {
    faq: [["How do I count the words in a PDF?", "Open it here: you get the total words, characters and sentences, and the count for each page."]],
  },

  // Convert to PDF
  "scan-to-pdf": {
    faq: [
      ["Can I scan documents with my phone without an app?", "Yes. Open this page on your phone, allow the camera, photograph each page and download the PDF."],
      ["Are the pictures uploaded?", "No. They're taken and turned into a PDF on your phone."],
    ],
  },
  "word-to-pdf": {
    faq: [
      ["Will the PDF look the same as my Word document?", "Yes: layout, tables, images, headers and footers are kept. Use common fonts, or embed them in Word, so the text doesn't change."],
      ["How big can the files be?", "Up to 200 MB each, several at a time. They're deleted from our server as soon as the PDF is ready."],
    ],
  },
  "powerpoint-to-pdf": {
    faq: [["Are speaker notes included?", "No. Each slide becomes one page as it appears on screen, without notes."]],
  },
  "excel-to-pdf": {
    faq: [["Why is my spreadsheet split across several pages?", "Wide sheets print in sections, as in Excel. Set the print area and choose “fit to one page wide” in Excel's page setup before converting."]],
  },
  "html-to-pdf": {
    faq: [["Can I save a web page as PDF?", "Yes. Paste its address; a real browser on our server opens the page and saves it as a PDF, with its styles and images."]],
  },
  "markdown-to-pdf": {
    faq: [["Does it support tables and code blocks?", "Yes: headings, lists, tables, quotes and code blocks are typeset for print."]],
    limits: ["Images linked from the web must be publicly reachable to appear in the PDF."],
  },
  "csv-to-pdf": {
    faq: [["How do I print a CSV as a table?", "Open the CSV: it becomes a table with the header row repeated on every page. Choose landscape for wide data."]],
    limits: ["Very wide data with many columns gets small text; remove columns you don't need first."],
  },
  "heic-to-pdf": {
    faq: [["How do I convert iPhone photos to PDF?", "Open the HEIC photos, put them in order, pick the page size and download one PDF."]],
    limits: ["Very large batches of full-resolution photos make a big PDF; compress it afterwards if it needs to be emailed."],
  },
  "email-to-pdf": {
    faq: [["How do I save a Gmail email as PDF?", "In Gmail, open the email, choose More › Download message to get an .eml file, and open that here."]],
  },
  "ebook-to-pdf": {
    faq: [["How do I convert EPUB to PDF?", "Open the EPUB: chapters, headings and images are laid out as printable pages."]],
  },
  "text-to-pdf": {
    faq: [["How do I turn a .txt file into a PDF?", "Open it or paste the text, choose the font and paper size, and download the PDF."]],
  },

  // Convert from PDF
  "pdf-to-jpg": {
    faq: [
      ["How do I convert a PDF to JPG images?", "Open the PDF, pick the pages and the quality (150 DPI for screens, 300 for print), and download one JPG per page as a ZIP."],
      ["Can I get the photos out of a PDF instead of whole pages?", "Yes: choose Extract images to save the embedded pictures at their original quality."],
    ],
    limits: ["High resolution on long documents makes large ZIP files; pick a page range if you only need some."],
  },
  "pdf-to-png": {
    faq: [["PNG or JPG?", "PNG for pages with text, diagrams and slides: it stays sharp. JPG for pages that are mostly photos: the files are smaller."]],
    limits: ["PNG files of full pages at 300 DPI are large; use 150 DPI for screens."],
  },
  "pdf-to-tiff": {
    faq: [["Can I make one multi-page TIFF?", "Yes. All pages go into a single TIFF file, which is what most archives and fax services expect."]],
    limits: ["TIFF files are large; grayscale and 200 DPI keep scans to a sensible size."],
  },
  "pdf-to-svg": {
    faq: [["Can I edit the SVG in Illustrator or Inkscape?", "Yes. Shapes stay shapes and text stays text, so you can change them in any vector editor."]],
  },
  "pdf-to-json": {
    faq: [["What's in the JSON?", "The document properties, page sizes, form fields and values, fonts, bookmarks, attachments, and any JavaScript or risky actions."]],
    limits: ["It describes the PDF's structure and fields; for the text itself use Extract text or PDF to Markdown."],
  },
  "pdf-to-powerpoint": {
    faq: [["Can I edit the slides?", "The slide shows the page as an image, with its text in the notes. For editable text, convert with PDF to Word, or use AI PDF to PowerPoint for new slides."]],
  },
  "pdf-to-excel": {
    faq: [["How do I copy a table from a PDF into Excel?", "Open the PDF here: tables are rebuilt into rows and columns, one sheet per page, ready to sort and sum."]],
  },
  "pdf-to-markdown": {
    faq: [["Why convert a PDF to Markdown?", "Markdown keeps headings, lists and tables as plain text, which pastes cleanly into Notion, Obsidian, GitHub and AI chats."]],
  },
  "pdf-to-pdfa": {
    faq: [["Which PDF/A should I choose?", "PDF/A-1b for older systems, PDF/A-2b for most portals and archives, and PDF/A-3b if the PDF must carry attached files."]],
  },
  "pdf-to-html": {
    faq: [["Will the web page look like the PDF?", "No: it's made to read well on any screen, with the text reflowing. The exact page layout isn't copied."]],
  },
  "pdf-to-epub": {
    faq: [["Can I read the EPUB on a Kindle?", "Yes. Send it with Amazon's Send to Kindle; Kobo and Apple Books open EPUB directly."]],
  },
  "pdf-to-csv": {
    faq: [["CSV or Excel?", "CSV for databases, scripts and imports; PDF to Excel if you want separate sheets and formatting."]],
  },
  "extract-text": {
    faq: [["How do I copy all the text from a PDF?", "Open it here: every word is extracted in reading order. Copy it or download it as a .txt file."]],
  },
  "extract-images": {
    faq: [["Are the images the same quality as in the PDF?", "Yes. They're saved as they're stored in the file, not re-rendered."]],
  },
  "pdf-to-webp": {
    faq: [["Why use WebP instead of JPG?", "WebP files are usually a quarter to a third smaller at the same quality, so pages with them load faster."]],
    limits: ["A few older programs don't open WebP; use PDF to JPG for those."],
  },
  "pdf-screenshot": {
    faq: [["How do I take a high-quality screenshot of a PDF page?", "Choose the page, the resolution (up to 4×) and a frame, then download it as PNG, JPG or WebP."]],
    limits: ["One page at a time; to save every page as an image, use PDF to JPG."],
  },

  // Edit
  "annotate-pdf": {
    faq: [
      ["Will others see my comments?", "Yes. They're saved as standard PDF annotations, which Acrobat, Preview, Edge and other readers show."],
      ["Can I highlight text in a PDF for free?", "Yes. Highlights snap to the real text, across several lines, and stay when you download."],
    ],
    limits: ["Highlighting needs selectable text; on scanned pages, draw a box instead or run OCR PDF first."],
  },
  "overlay-pdf": {
    faq: [["How do I add a letterhead to a PDF?", "Open your document and your letterhead PDF, choose Underneath and which pages get it, and download. Both stay sharp and the text stays selectable."]],
    limits: ["The overlay page is stretched to fit when the two PDFs have different page sizes."],
  },
  "watermark-pdf": {
    faq: [["Can a watermark be removed?", "A watermark added here is part of the page content; it's not trivial to remove, but determined people can. For sensitive copies, add a visible name and date to discourage sharing."]],
    limits: ["Image watermarks are added at their own resolution; use a sharp PNG."],
  },
  "page-numbers": {
    faq: [["How do I start page numbers from page 2?", "Choose which pages are numbered and the starting number, such as starting at 1 on page 2 to skip a cover."]],
  },
  "remove-watermark": {
    faq: [["Can it remove any watermark?", "Only watermarks stored as separate text or images. A watermark printed into a scanned page is part of the picture and can't be lifted out."]],
  },
  "crop-pdf": {
    faq: [["How do I crop a PDF?", "Draw the box on the page preview or pick a preset margin, choose the pages, and download."]],
  },
  "pdf-forms": {
    faq: [["How do I fill a PDF form online?", "Open the PDF: every field is listed as a normal form. Fill it in and download; flatten it for a final copy nobody can change."]],
  },
  "bates-numbering": {
    faq: [["What is Bates numbering?", "A unique, sequential number on every page of a legal production, such as ABC-000123, so any page can be cited exactly."]],
    limits: ["Numbers are added as text in a corner; make sure that corner is empty on every page."],
  },
  "header-footer": {
    faq: [["Can I add the date and file name automatically?", "Yes. Use the page number, page count, date and file name fields in any of the six slots."]],
    limits: ["Headers and footers are added on top of the page; pages with content in the margins may overlap."],
  },
  "edit-metadata": {
    faq: [["Why change PDF metadata?", "The title shows in browser tabs and search results, and the author field can reveal names you didn't mean to share."]],
    limits: ["Some apps keep a second copy of the properties (XMP); Sanitize PDF removes both."],
  },
  "invert-colours": {
    faq: [["How do I make a dark-mode PDF?", "Choose Dark mode: the pages are inverted to light text on a dark background, easier to read at night."]],
  },
  "text-to-handwriting": {
    faq: [["Does it look like real handwriting?", "Every letter varies slightly in shape, size and position, as real writing does, on lined, squared or plain paper."]],
    limits: ["English (Latin) letters only."],
  },
  "pdf-to-handwriting": {
    faq: [["Can I turn notes in a PDF into handwritten pages?", "Yes: the PDF's text is written out again in a handwriting style of your choice."]],
  },
  "gst-invoice": {
    faq: [
      ["Is this GST invoice format valid?", "It includes the fields Rule 46 of the CGST Rules requires: GSTINs, invoice number and date, HSN/SAC, taxable value, the tax split and place of supply."],
      ["Does it work out CGST, SGST and IGST?", "Yes, from your state and the place of supply: CGST and SGST within a state, IGST between states."],
    ],
  },
  "quotation-maker": {
    faq: [["What should a quotation include?", "Your details, the customer's, each item with quantity, rate and tax, the total, and how long the price is valid."]],
  },
  "proforma-invoice": {
    faq: [["What's the difference between a proforma and a tax invoice?", "A proforma invoice is a quote that looks like an invoice, often used to ask for an advance. The tax invoice is issued when the goods or services are supplied."]],
  },
  "delivery-challan": {
    faq: [["When is a delivery challan used instead of an invoice?", "When goods move without a sale: job work, transfers between branches, goods sent on approval, or delivery in parts."]],
  },
  "salary-slip": {
    faq: [["What should a salary slip include?", "The employee's details, paid days, each earning and deduction, gross pay, total deductions and net pay in figures and words."]],
  },
  "stamp-pdf": {
    faq: [["Can I add a “Received” or “Paid” stamp to a PDF?", "Yes. Pick a ready stamp or type your own, add the date, and place it on the pages you choose."]],
  },
  "qr-code-pdf": {
    faq: [["How do I add a UPI payment QR code to an invoice PDF?", "Enter your UPI ID and amount, place the code on the page, and add a caption such as “Scan to pay”."]],
  },
  "pdf-bookmarks": {
    faq: [["How do I add bookmarks to a PDF?", "Type one line per bookmark with its page number; indent a line to nest it under the one above."]],
  },
  "pdf-attachments": {
    faq: [["How do I get files out of a PDF?", "Open it: every attached file is listed with a download button, including paperclip attachments placed on pages."]],
  },
  "remove-annotations": {
    faq: [["How do I remove all comments from a PDF?", "Open it here and remove every comment, highlight and drawing in one step, on all pages or some."]],
  },
  "bill-generator": {
    faq: [["Can I make a bill without GST?", "Yes. Choose no tax for a simple bill, or GST with CGST and SGST or IGST."]],
    limits: ["Bill numbers and your details are remembered in this browser only."],
  },
  "purchase-order": {
    faq: [["What should a purchase order include?", "The PO number and date, supplier, items with quantity and price, delivery address, payment terms and total."]],
    limits: ["PO numbers and your details are remembered in this browser only."],
  },
  "credit-note": {
    limits: ["A credit note must be reported in your GST return for the period; this tool only makes the document."],
  },
  "packing-slip": {
    faq: [["Does a packing slip show prices?", "No. It lists what's in the box and how many, so the customer can check the delivery."]],
    limits: ["It isn't an invoice or an e-way bill; send those separately where needed."],
  },
  "expense-report": {
    faq: [["How do I make an expense report?", "Add each expense with its date, category and amount, mark the ones the company paid, enter any advance, and download the PDF."]],
    limits: ["Receipts aren't attached to the PDF; send them alongside."],
  },
  "invoice-hours": {
    faq: [["How do I invoice for hours worked?", "Log each task with its start and end times or hours, set your rate and rounding, and the invoice adds up the time and the amount."]],
    limits: ["Rates and times are what you enter; it doesn't track time for you."],
  },
  "pdf-add-date": {
    faq: [["How do I add a date to every page of a PDF?", "Choose the date and its format, the position, and the pages, then download."]],
    limits: ["The date is added as text on top of the page; choose a corner that's empty."],
  },
  "pdf-margins": {
    faq: [["How do I add a binding margin to a PDF?", "Add a gutter: it alternates sides on odd and even pages, so double-sided pages bind correctly."]],
    limits: ["Adding margins makes the page bigger; to keep the paper size, use Resize PDF pages afterwards."],
  },

  // Security
  "unlock-pdf": {
    faq: [
      ["How do I remove a password from a PDF?", "Open the PDF, type its password once, and download a copy that opens without one."],
      ["Can it unlock a PDF if I forgot the password?", "No. You need the password; this tool doesn't guess or crack passwords."],
    ],
  },
  "redact-pdf": {
    faq: [["Is drawing a black box over text enough?", "No: the text is still in the file and can be copied out. Redact PDF deletes the text itself as well as covering it."]],
  },
  "remove-restrictions": {
    faq: [["Why can't I print or copy from my PDF?", "Its creator set permission flags. If it opens without a password, this saves a copy without those flags."]],
  },
  "auto-redact-pii": {
    faq: [["Which personal data does it find?", "Aadhaar, PAN, card and bank account numbers, emails, phone numbers and similar identifiers, checked with their number patterns to avoid false matches."]],
  },
  "privacy-scanner": {
    faq: [["What can a PDF reveal about me?", "Author names, the software and computer used, edit history, comments, attachments, and personal numbers in the text. The scanner lists each."]],
    limits: ["Only selectable text is checked for personal numbers; scanned pages need OCR PDF first."],
  },
  "file-fingerprint": {
    faq: [["How do I check a file hasn't been changed?", "Compare its SHA-256 fingerprint with the one the sender gives you. If even one byte differs, the fingerprints won't match."]],
    limits: ["A matching fingerprint proves the file is identical, not that it's safe or who made it."],
  },
  "sanitize-pdf": {
    faq: [["What does sanitizing a PDF remove?", "Scripts, actions that launch programs or submit forms, attached files, and author and software metadata. The pages look exactly the same."]],
  },
  "verify-pdf-signature": {
    faq: [["How do I check a digital signature in a PDF?", "Open the PDF: each signature is checked against the document, and you see the signer, issuer, date and whether anything changed after signing."]],
  },
  "pdf-change-password": {
    faq: [["How do I change a PDF's password?", "Open it with the current password, type the new one and download. The new copy is encrypted with AES-256."]],
  },

  // AI and comparison
  "compare-pdf": {
    faq: [
      ["How do I compare two PDF files?", "Open both. Text mode lists every word added or removed; Visual mode highlights changed areas on each page in red."],
      ["Are the documents uploaded?", "No. The comparison runs in your browser, without AI."],
    ],
  },
  "summarize-pdf": {
    faq: [
      ["How long can the PDF be?", "Up to 500 pages or 400,000 characters of text. For longer documents, split them and summarise each part."],
      ["Is my document stored?", "No. Only its text is sent to our AI provider to write the summary, and nothing is kept."],
    ],
    limits: [OCR_FIRST],
  },
  "translate-pdf": {
    faq: [["Which languages can I translate a PDF into?", "21 languages, including Hindi, Tamil, Telugu, Marathi, Bengali, Gujarati, Arabic, Spanish, French, German, Chinese and Japanese."]],
    limits: [OCR_FIRST, "Up to 500 pages or 400,000 characters per document."],
  },
  "chat-with-pdf": {
    faq: [["Can I ask questions about a PDF?", "Yes. Ask in your own words; answers come from the document and cite the pages they rely on, so you can check them."]],
  },
  "pdf-to-audio": {
    faq: [["Can I listen to a PDF?", "Yes. It's read aloud by your device's voices, highlighting each sentence, at the speed you choose."]],
  },
  "quiz-generator": {
    faq: [["Can I make a quiz from my notes?", "Yes. Open the PDF, pick the question types and difficulty, and get a quiz with an answer key showing the page for each answer."]],
  },
  "flashcard-maker": {
    faq: [["Can I import the flashcards into Anki or Quizlet?", "Yes: download the import file for either, or print the cards as a table."]],
  },
  "ai-data-extraction": {
    faq: [["Can it read many invoices at once?", "Yes. Open them together to get one spreadsheet with a summary row per invoice and every line item."]],
  },
  "pdf-to-presentation-ai": {
    faq: [["Can AI make a PowerPoint from a PDF?", "Yes: the main points become short bullets on editable slides, with speaker notes, in a .pptx you can change."]],
  },
  "ats-resume-checker": {
    faq: [["What is an ATS?", "An applicant tracking system: software many employers use to store and filter resumes, often by keywords from the job description, before a person reads them."]],
  },
};
