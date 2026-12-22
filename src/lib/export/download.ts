/**
 * How long a download's object URL outlives its click.
 *
 * Nothing tells the page when the browser has finished with it: Safari reads
 * the URL only once its « allow downloads? » prompt is answered, and copies a
 * large file after the click. Revoked at 100 ms, such a download fails.
 */
export const DOWNLOAD_URL_LIFETIME_MS = 60_000;

/**
 * Hand a blob to the browser as a download.
 *
 * One implementation for every export path — the recorder, the frame
 * sequence and the still snapshot each used to carry their own copy of this
 * six-line dance, and they drifted (only two of the three put the export
 * dimensions in the filename).
 */
export function triggerDownload(
  blob: Blob, filename: string
): void {
  const url = URL.createObjectURL( blob );
  const anchor = document.createElement( "a" );

  anchor.style.display = "none";
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild( anchor );
  anchor.click();
  anchor.remove();

  setTimeout(
    () => URL.revokeObjectURL( url ),
    DOWNLOAD_URL_LIFETIME_MS
  );
}

/** Human-readable byte count for the variant list's "done" state. */
export function formatBytes( bytes: number ): string {
  if ( bytes < 1024 ) {
    return `${ bytes } B`;
  }

  const units = [
    "KB",
    "MB",
    "GB"
  ];
  let value = bytes / 1024;
  let unit = 0;

  while ( value >= 1024 && unit < units.length - 1 ) {
    value /= 1024;
    unit++;
  }

  return `${ value.toFixed( value < 10 ? 1 : 0 ) } ${ units[ unit ] }`;
}
