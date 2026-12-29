import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// Makes a photo a sensible size without opening the whole of it, because iOS gives an extension
/// little memory. What the camera wrote in the file, such as where it was taken, is left behind.
struct SharedPhoto {
    let longestSide: Int
    let quality: Double

    func jpeg(from file: URL) -> Data? {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: longestSide
        ]
        guard let source = CGImageSourceCreateWithURL(file as CFURL, nil),
            let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        else { return nil }
        let data = NSMutableData()
        guard
            let jpeg = CGImageDestinationCreateWithData(
                data, UTType.jpeg.identifier as CFString, 1, nil)
        else { return nil }
        CGImageDestinationAddImage(
            jpeg, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        return CGImageDestinationFinalize(jpeg) ? data as Data : nil
    }
}
