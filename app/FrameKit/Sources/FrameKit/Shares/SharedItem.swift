import Foundation

/// Something another app shared, waiting to become a recipe.
public enum SharedItem: Equatable, Sendable {
    /// A link, or words such as a recipe selected on a page.
    case text(String)
    /// A JPEG.
    case photo(Data)
}
