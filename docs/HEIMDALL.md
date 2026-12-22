# Heimdall
The installable web app lives at /heimdall/ with its own scoped service worker and manifest. Data, learned supplier preferences and file handles are stored in IndexedDB per device. The local reader uses PDF.js 5.4.624 and Tesseract.js 6.0.1 with Icelandic LSTM data. Documents over 25 MB are skipped and only the first 12 PDF pages are processed. Review details manually before exporting. Approval is local and creates no accounting entries. The folder picker supports local or synced folders where available. Test with synthetic images and PDFs only.

## Google Drive

The optional /api/heimdall-drive endpoint requires the existing Brunahólf administrator session and the accounting Drive connection. In Stillingar choose Prófa tengingu and, if needed, Stofna innhólf. The user selects individual files in Heimdall / Innbox or confirms a copy to a supported company/year folder. Only private owned folders are eligible. No background uploads or accounting writes. Drive transfers are limited to 4 MiB per file. Never use a shared browser profile to review private documents. The local archive remains in that browser even after signing out of Brunahólf.

## Invoice reader and year folder
The Brunahólf 2026 button uses sourceList and sourceRead. Set HEIMDALL_BRUNAHOLF_2026_FOLDER_ID in the production Functions environment. The server checks the admin session, private ownership, type and parent before reading a file. These operations do not modify Drive. The folder ID is never accepted from a client. The app pages through direct children, skips previously imported checksums and reads on demand. Keep the browser open until processing finishes. Existing local items can be read again using Lesa aftur.

Dates display as DD-MM-YYYY. The optional filename tokens {kort} and {iso} add the card ending and ISO date, respectively. The reader uses invoice layout and labels to suggest the seller, invoice number, date and VAT-inclusive total. Never infer a card ending from an invoice number. Review suggestions before approval. No invoice data is included in source control.
