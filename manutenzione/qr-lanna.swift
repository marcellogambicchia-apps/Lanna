import Foundation
import CoreImage
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
guard CommandLine.arguments.count == 2,
      let data = CommandLine.arguments[1].data(using: .utf8), data.count < 150,
      let filter = CIFilter(name:"CIQRCodeGenerator") else { exit(2) }
filter.setValue(data, forKey:"inputMessage")
filter.setValue("M", forKey:"inputCorrectionLevel")
guard let image = filter.outputImage else { exit(3) }
let scale: CGFloat = 8
let withMargin = image.composited(over: CIImage(color:.white))
    .cropped(to:image.extent.insetBy(dx:-4,dy:-4))
    .transformed(by:CGAffineTransform(scaleX:scale,y:scale))
guard let cg = CIContext(options:[.useSoftwareRenderer:true]).createCGImage(withMargin,from:withMargin.extent) else { exit(4) }
let buffer = NSMutableData()
guard let out = CGImageDestinationCreateWithData(buffer,UTType.png.identifier as CFString,1,nil) else { exit(5) }
CGImageDestinationAddImage(out,cg,nil)
guard CGImageDestinationFinalize(out) else { exit(6) }
FileHandle.standardOutput.write(buffer as Data)
