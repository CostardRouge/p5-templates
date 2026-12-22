import {
  triggerDownload
} from "@/lib/export/download";

async function fetchDownload(
  url: string,
  options?: {
    method?: string;
    body?: FormData;
  }
) {
  const {
    method = "GET", body
  } = options || {};
  const response = await fetch(
    url,
    {
      method,
      body
    }
  );

  if ( !response.ok ) {
    throw new Error( "download failed" );
  }

  const blob = await response.blob();

  const contentDisposition = response.headers.get( "Content-Disposition" );
  let filename = "download.png";

  if ( contentDisposition ) {
    const match = contentDisposition.match( /filename="?(.+?)"?$/ );

    if ( match ) {
      filename = match[ 1 ];
    }
  }

  triggerDownload(
    blob,
    filename
  );
}

export default fetchDownload;
