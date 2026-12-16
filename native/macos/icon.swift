// Render the repository mark on a rounded graphite tile at each native icon size.
import AppKit
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
// The three vertices follow chemflow/web/mark.svg in AppKit coordinates.
func drawMark(_ pixels: CGFloat) {
    let mint = NSColor(srgbRed: 0.37, green: 0.94, blue: 0.81, alpha: 1)
    mint.set()
    let mark = NSBezierPath()
    let points = [NSPoint(x: pixels*0.5, y: pixels*0.71),
                  NSPoint(x: pixels*0.29, y: pixels*0.35),
                  NSPoint(x: pixels*0.71, y: pixels*0.35)]
    mark.move(to: points[0])
    mark.line(to: points[1])
    mark.line(to: points[2])
    mark.close()
    mark.lineWidth = pixels*0.055
    mark.stroke()
    for point in points {
        let radius = pixels*0.072
        NSBezierPath(ovalIn: NSRect(x: point.x-radius, y: point.y-radius, width: 2*radius, height: 2*radius)).fill()
    }
}
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let n = size * scale
        let pixels = CGFloat(n)
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)!
        let box = NSRect(x: 0, y: 0, width: pixels, height: pixels)
        let tile = box.insetBy(dx: pixels * 0.09, dy: pixels * 0.09)
        let r = pixels * 0.19
        let path = NSBezierPath(roundedRect: tile, xRadius: r, yRadius: r)
        NSGradient(starting: NSColor(calibratedWhite: 0.08, alpha: 1),
                   ending: NSColor(calibratedWhite: 0.25, alpha: 1))!.draw(in: path, angle: 90)
        drawMark(pixels)
        NSGraphicsContext.restoreGraphicsState()
        let suffix = scale == 2 ? "@2x" : ""
        let file = folder.appendingPathComponent("icon_\(size)x\(size)\(suffix).png")
        try rep.representation(using: .png, properties: [:])!.write(to: file)
    }
}
