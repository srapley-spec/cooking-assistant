/** Finds a GPS position in a JPEG, PNG or WebP. */

const TIFF_HEADERS = [Buffer.from('II*\0', 'latin1'), Buffer.from('MM\0*', 'latin1')];
const GPS_TAG = 0x8825;
const ENTRY_SIZE = 12;
const XMP_LOCATION = /exif:GPS(?:Latitude|Longitude)/;

/** Whether the directory of EXIF tags that starts at `tiff` points to a GPS directory. */
function exifHasGps(image: Buffer, tiff: number): boolean {
  const littleEndian = image[tiff] === 'I'.charCodeAt(0);
  const uint16 = (at: number) => (littleEndian ? image.readUInt16LE(at) : image.readUInt16BE(at));
  const uint32 = (at: number) => (littleEndian ? image.readUInt32LE(at) : image.readUInt32BE(at));
  if (tiff + 8 > image.length) return false;
  const directory = tiff + uint32(tiff + 4);
  if (directory + 2 > image.length) return false;
  const count = uint16(directory);
  for (let entry = 0; entry < count; entry += 1) {
    const at = directory + 2 + entry * ENTRY_SIZE;
    if (at + ENTRY_SIZE > image.length) return false;
    if (uint16(at) === GPS_TAG) return true;
  }
  return false;
}

function positionsOf(image: Buffer, marker: Buffer): number[] {
  const positions: number[] = [];
  for (let at = image.indexOf(marker); at !== -1; at = image.indexOf(marker, at + 1)) {
    positions.push(at);
  }
  return positions;
}

export function hasLocation(image: Buffer): boolean {
  if (XMP_LOCATION.test(image.toString('latin1'))) return true;
  return TIFF_HEADERS.flatMap((header) => positionsOf(image, header)).some((tiff) =>
    exifHasGps(image, tiff),
  );
}
