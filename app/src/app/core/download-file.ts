/**
 * Lets the browser download a file that was made in the app.
 *
 * @param document - The page.
 * @param file - The file, whose name it gets.
 */
export function downloadFile(document: Document, file: File): void {
  const address = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = address;
  link.download = file.name;
  link.click();
  // The browser needs it until the download has started.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
