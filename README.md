# FolioFill

A free PDF editor and form filler that runs in your browser. Open a PDF, write on it, sign it and download it. There is no login, and your files never leave your device.

**Live app:** [folio-fill.web.app](https://folio-fill.web.app/)

**Windows app:** [Get it from the Microsoft Store](https://apps.microsoft.com/detail/9NJX5F152LZ0)

## What it does

- **Fill forms:** text boxes, checkboxes, radio buttons and dropdowns already in the PDF
- **Add text and dates** anywhere on a page
- **Stamp** checkmarks, crosses and dots
- **Sign** by drawing, typing or uploading a signature
- **Draw, highlight and white out**
- **Manage pages:** rotate, delete or add a blank page
- **Edit Word documents:** open a `.docx`, change it and save it as `.docx`
- **Undo and redo**
- **Light and dark themes** that follow your system until you choose one
- **Install it and work offline** from Edge or Chrome, then open PDFs with a right-click on Windows

### Shortcuts

| Key | Tool | Key | Tool |
|---|---|---|---|
| `V` | Select | `S` | Sign |
| `T` | Text | `D` | Draw |
| `C` | Check | `H` | Highlight |
| `K` | Date | `W` | Whiteout |

`Ctrl+Z` undoes, `Ctrl+Shift+Z` redoes, the arrow keys nudge the selected item and `Delete` removes it. On a Mac, use `Cmd` instead of `Ctrl`.

## Privacy

Files are opened, edited and saved in your browser. There is no server and nothing is uploaded. The fonts are included, so the app makes no requests to other sites. Read the [privacy page](https://folio-fill.web.app/privacy.html).

## Know the limits

- **Whiteout is not redaction.** It covers text, but the original stays in the PDF and can still be copied. Do not use it to hide private information.
- **Protected PDFs are not supported.** Remove the password or editing restrictions first.
- **Some characters are saved as images.** The standard PDF fonts cannot write every letter, such as `ọ` or `ẹ`. That text looks right, but it cannot be selected or searched in the saved file.

- **Word support is for `.docx` only.** Save older `.doc` files as `.docx` first. The PDF tools, such as signing and whiteout, do not work on Word files.
- **Word fonts may be swapped.** Fonts that cannot be shipped are shown with free ones of the same width where possible, and the saved file keeps the original font names.

## Run it locally

You need [Bun](https://bun.sh/). No API keys or environment variables are required.

```bash
bun install
bun run dev
```

Then open <http://localhost:3000>.

| Command | What it does |
|---|---|
| `bun run dev` | Starts the development server |
| `bun run lint` | Checks the types |
| `bun run build` | Builds the site into `dist/` |
| `bun run preview` | Serves the built site locally |

## Deployment

Every push to `main` is type-checked, built and deployed to Firebase Hosting by [GitHub Actions](.github/workflows/firebase-hosting.yml). Pull requests are checked and built, but not deployed.

## Built with

React, TypeScript, Vite and Tailwind CSS. [PDF.js](https://mozilla.github.io/pdf.js/) displays the pages and [pdf-lib](https://pdf-lib.js.org/) writes the edited file. FolioFill started as a Google AI Studio project.

## Licence

[MIT](LICENSE)
