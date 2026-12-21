// FAQs and limits for the image tools (SEO phase B, docs/SEO_PLAN.md).
import type { ToolExtra } from "./types";

/** For effect tools: what happens to the file. */
const RESAVE = "The result is saved as a new image; the original file isn't changed.";

export const IMAGE_EXTRAS: Record<string, ToolExtra> = {
  "image-editor": {
    faq: [
      ["Can I edit photos online without installing anything?", "Yes. Crop, straighten, adjust light and colour, add filters and text, then save as JPG, PNG or WebP. The photo is edited in your browser."],
      ["Does editing reduce quality?", "Edits are applied once, when you save. Save as PNG to keep every pixel, or JPG at high quality for a smaller file."],
    ],
    limits: ["One image at a time, with no layers beyond text; for batches use Image filters or Batch images.", "Very large photos (over about 50 megapixels) can be slow on phones."],
  },
  "compress-image": {
    faq: [
      ["How do I reduce an image's file size without losing quality?", "Lower the JPG or WebP quality to about 75–85%: the file usually shrinks by half or more with no difference you can see. Resizing a huge photo saves even more."],
      ["Should I compress a PNG or convert it to JPG?", "For photos, converting to JPG or WebP saves far more. For screenshots and logos, keep PNG so text and edges stay sharp."],
    ],
  },
  "resize-image": {
    faq: [
      ["How do I resize a photo for a form that asks for 200 × 230 pixels?", "Enter the width and height in pixels, choose Crop to fill so the photo isn't stretched, and set a maximum KB if the form has one."],
      ["What does DPI do?", "DPI only matters for printing: it sets how many pixels go into each inch. For centimetre or inch sizes, pick the DPI the form asks for, often 300."],
    ],
    limits: ["Making a small image bigger can't add detail; it will look soft."],
  },
  "crop-image": {
    faq: [["How do I crop a photo to a square or 16:9?", "Pick the ratio, drag the frame over the part you want to keep, and save."]],
    limits: ["One image at a time; to crop a batch to the same shape, use Batch crop."],
  },
  "convert-image": {
    faq: [
      ["Which image formats can I convert?", "It opens JPG, PNG, WebP, GIF, BMP, SVG, AVIF, TIFF and HEIC, and saves JPG, PNG or WebP."],
      ["Which format should I choose?", "JPG for photos, PNG for screenshots, logos and transparency, WebP for the smallest files on websites."],
    ],
  },
  "remove-watermark-image": {
    faq: [["How does it remove a watermark?", "Brush over the mark and the area is filled in from the textures and colours around it, like a healing brush."]],
  },
  "rotate-image": {
    faq: [["Why does my photo show sideways on some sites?", "Phones store the photo sideways and add a note (EXIF orientation) to turn it. Rotating here turns the pixels themselves, so it shows correctly everywhere."]],
    limits: ["Rotation is in steps of 90°; to straighten a slightly tilted photo, use the image editor."],
  },
  "thumbmark-maker": {
    faq: [["How do I take a good thumb impression photo?", "Press your thumb firmly on an ink pad, then once on white paper. Photograph it in daylight, straight from above, and open the photo here."]],
  },
  "webp-to-jpg": {
    faq: [["Why are images I save from websites WebP?", "Sites use WebP because it loads faster. Many apps and upload forms still only accept JPG, so convert it here."]],
    limits: ["Animated WebP images become a still JPG of the first frame."],
  },
  "png-to-jpg": {
    faq: [["Will converting PNG to JPG reduce quality?", "Slightly, as JPG compresses. At 90% or more the difference is hard to see on photos; text and sharp lines show it more."]],
  },
  "jpg-to-png": {
    faq: [["Does JPG to PNG make the background transparent?", "No. PNG can hold transparency, but converting keeps the background as it is. Use Remove background for a transparent one."]],
  },
  "tiff-to-jpg": {
    faq: [["How do I open a TIFF on my phone?", "Most phones can't show TIFF. Convert it to JPG here and it opens in any gallery or app."]],
  },
  "image-to-text": {
    faq: [
      ["Can I copy text from a photo?", "Yes. Open the photo or screenshot; the text is recognised on your device and you can copy it or download it as a .txt file."],
      ["Does it read Hindi?", "Yes, printed Hindi in Devanagari as well as English."],
    ],
  },
  "watermark-image": {
    faq: [["How do I add my logo to many photos at once?", "Open all the photos, choose your logo PNG, set the corner, size and opacity, and download them together."]],
    limits: ["A watermark discourages copying but can be cropped or painted out by someone determined; tiled watermarks are hardest to remove."],
  },
  "blur-image": {
    faq: [["Can blurred text be un-blurred?", "Light blur can sometimes be partly reversed. For numbers and names, use the black box, which removes them completely."]],
  },
  "photo-collage": {
    faq: [["How many photos can a collage hold?", "Any number; the grid rearranges itself. Between 2 and 12 photos look best on a phone screen."]],
    limits: ["Photos are cropped to fill their cells; put the important part near the middle."],
  },
  "batch-rename": {
    faq: [["Does renaming change the files?", "No. Only the names change; you download copies with the new names, and the contents are identical."]],
    limits: ["Renamed files are downloaded as copies (in a ZIP); the originals on your device keep their names."],
  },
  "qr-code-generator": {
    faq: [
      ["Do these QR codes expire?", "No. The information is in the code itself, not on a server, so it works forever and nothing tracks who scans it."],
      ["Can I make a UPI payment QR code?", "Yes. Enter your UPI ID, name and, if you like, a fixed amount; any UPI app can scan it."],
    ],
  },
  "image-filters": {
    faq: [["Can I apply the same filter to many photos?", "Yes. Open them all, pick a filter and its strength, and download them together."]],
    limits: [RESAVE],
  },
  "image-effects": {
    faq: [["Which effects are there?", "21, including duotone, hue shift, posterize, threshold, emboss, edge detection, pencil sketch, halftone, pixel art, vignette and film grain."]],
    limits: [RESAVE],
  },
  "sepia-filter": {
    faq: [["How do I make a photo look old?", "Apply sepia at full strength, then add a vignette and some film grain for an aged print look."]],
    limits: [RESAVE],
  },
  "invert-image": {
    faq: [["How do I invert the colours of an image?", "Open it here: every colour becomes its opposite, white to black, blue to orange. Invert again to get the original back."]],
  },
  "duotone-generator": {
    faq: [["What is a duotone?", "A photo printed with two colours: one replaces the darks, the other the lights, as in many music and brand posters."]],
    limits: [RESAVE],
  },
  "posterize-image": {
    faq: [["What does posterize do?", "It reduces each colour channel to a few levels, so smooth shading becomes flat bands of colour."]],
    limits: ["Few levels on photos with gradients (skies, skin) give strong banding, which is the effect but can look harsh."],
  },
  "threshold-image": {
    faq: [["How do I turn a photo into pure black and white?", "Open it and move the cutoff: pixels brighter than it become white, darker ones black. Useful for stencils and scanned signatures."]],
    limits: ["Fine shading is lost by design; use a grayscale filter to keep it."],
  },
  "emboss-image": {
    faq: [["What does emboss do to a photo?", "It turns edges into raised or sunken ridges lit from one side, like a design pressed into metal."]],
    limits: [RESAVE],
  },
  "edge-detection": {
    faq: [["How do I make a colouring page from a photo?", "Run edge detection, then invert the result so the lines are dark on white, and print it."]],
    limits: ["Busy photos give many small edges; simple subjects on plain backgrounds give the cleanest lines."],
  },
  "photo-to-sketch": {
    faq: [["How do I turn a photo into a pencil sketch?", "Open it and choose graphite or coloured pencil; adjust the strength until the lines look right."]],
    limits: ["Portraits and buildings with clear edges sketch best; dark, low-contrast photos come out faint."],
  },
  "halftone-generator": {
    faq: [["What is a halftone?", "The dot pattern printers use to make shades from one ink: big dots for dark areas, small ones for light."]],
    limits: ["Small images with large dots lose detail; use a large photo for fine dots."],
  },
  "pixel-art-maker": {
    faq: [["How do I make pixel art from a photo?", "Choose the block size and, for a retro look, fewer colours. Save as PNG so the blocks stay sharp."]],
  },
  "colorize-image": {
    faq: [["Can it colour an old black-and-white photo?", "No. It tints the whole image in one colour. Realistic colourising needs an AI tool."]],
  },
  "vignette-effect": {
    faq: [["What is a vignette?", "A soft darkening (or lightening) towards the edges of a photo, which draws the eye to the centre."]],
    limits: [RESAVE],
  },
  "film-grain": {
    faq: [["How do I add film grain to a photo?", "Open it, set the amount and size of the grain, and save as PNG to keep the texture crisp."]],
  },
  "sharpen-image": {
    faq: [["Can I fix a blurry photo?", "Sharpening makes slightly soft photos look crisper. It can't fix motion blur or a photo that's badly out of focus."]],
  },
  "gamma-correction": {
    faq: [["Gamma or brightness: what's the difference?", "Brightness shifts every tone equally and can wash out highlights. Gamma lifts or deepens mid-tones while keeping black and white where they are."]],
    limits: [RESAVE],
  },
  "hue-shift": {
    faq: [["How do I change the colours of an image?", "Turn the hue slider: every colour moves round the colour wheel by the same amount, while greys stay grey."]],
    limits: ["Every colour shifts together; to change one colour only, use the image editor."],
  },
  "solarize-image": {
    faq: [["What is solarisation?", "A darkroom effect where the brightest tones turn negative, giving surreal, metallic-looking highlights."]],
    limits: [RESAVE],
  },
  "image-color-blindness": {
    limits: ["Simulations show typical colour vision deficiency; real experience varies between people."],
  },
  "color-blindness-simulator": {
    faq: [["Which types of colour blindness are shown?", "Protanopia (red-blind), deuteranopia (green-blind), tritanopia (blue-blind) and achromatopsia (no colour), side by side."]],
    limits: ["Simulations show typical colour vision deficiency; real experience varies between people."],
  },
  "jpg-to-webp": {
    faq: [["How much smaller is WebP than JPG?", "Usually 25–35% smaller at the same visual quality, which helps pages load faster."]],
    limits: ["A few older programs and some upload forms don't accept WebP; keep the JPG too."],
  },
  "png-to-webp": {
    faq: [["Does WebP keep transparency?", "Yes. Logos and cut-outs stay transparent, usually at a fraction of the PNG's size."]],
    limits: ["Below about 80% quality, sharp text and lines can get fuzzy edges; screenshots look best at 90% or more."],
  },
  "webp-to-png": {
    faq: [["How do I save a WebP image as PNG?", "Open the WebP files here and download them as PNG. Transparency is kept."]],
    limits: ["Animated WebP images become a still PNG of the first frame."],
  },
  "avif-to-jpg": {
    faq: [["What is an AVIF file?", "A modern image format, smaller than JPG and WebP, used by many websites. Older apps can't open it, so convert it to JPG."]],
  },
  "avif-to-png": {
    faq: [["AVIF to PNG or to JPG?", "PNG for graphics and images with transparency; JPG for photos, where it makes smaller files."]],
  },
  "bmp-to-png": {
    faq: [["Does converting BMP to PNG lose quality?", "No. PNG is lossless, so every pixel is kept; the file is just much smaller."]],
    limits: ["Photos stay large as PNG; for photos, BMP to JPG makes much smaller files."],
  },
  "gif-to-png": {
    faq: [["Can I convert an animated GIF to PNG?", "You get the first frame as a PNG. To save every frame, use GIF frame extractor."]],
    limits: ["GIFs have at most 256 colours, so the PNG can't add detail or colours that weren't there."],
  },
  "svg-to-png": {
    faq: [["How do I convert SVG to a high-resolution PNG?", "Choose the width (up to 8192 px) or 2×/4×: the SVG is drawn at that size, so the PNG stays sharp."]],
  },
  "image-to-base64": {
    faq: [["When should I use a Base64 image?", "For small icons and logos you want inside HTML, CSS or JSON without a separate file. Large images are better as files."]],
  },
  "image-optimizer": {
    faq: [["What's the best format for website images?", "WebP for most images; it's smaller than JPG and PNG and every current browser shows it. This tool picks the size and compression for you."]],
    limits: ["If the optimized file isn't smaller, the original is kept."],
  },
  "image-transform": {
    faq: [["Can I crop many images to the same ratio?", "Yes. Pick the ratio and which part to keep (centre, top…) and every image is cropped the same way."]],
    limits: ["Cropping removes the outside of each image; check images whose subject isn't centred."],
  },
  "image-flip": {
    faq: [["How do I mirror a selfie?", "Flip it horizontally: the photo turns left to right, so text and the parting in your hair read the right way round."]],
    limits: ["Flipping mirrors everything in the picture, including any text in it."],
  },
  "batch-rotate": {
    faq: [["How do I rotate many photos at once?", "Open them all, choose the rotation, and download them together. Each photo's EXIF orientation is applied first, so they turn as you see them."]],
    limits: ["Rotation is in steps of 90°."],
  },
  "batch-crop": {
    faq: [["How do I make all my photos square?", "Choose 1:1 and the part to keep; each photo is cropped as little as needed to become square."]],
    limits: ["Cropping removes the edges of each image; subjects near the edge may be cut."],
  },
  "image-border": {
    faq: [["How do I add a white border to a photo?", "Choose the border width and colour, and add padding or rounded corners if you like. Sizes scale with each image, so a batch matches."]],
    limits: ["Rounded corners and shadows need PNG to stay transparent; JPG fills them with the background colour."],
  },
  "rounded-corners": {
    faq: [["How do I round the corners of an image?", "Choose the radius; the corners become transparent in the PNG, so it sits cleanly on any background."]],
    limits: ["Corners are only see-through in PNG; JPG would fill them with a colour."],
  },
  "circle-crop": {
    faq: [["How do I make a round profile picture?", "Open the photo, place the circle over your face, and download a PNG with transparent corners."]],
    limits: ["Social sites crop to a circle themselves; upload the square PNG and they show it round."],
  },
  "batch-images": {
    faq: [["Can I resize, convert and rename many images at once?", "Yes. Set the size, format and name pattern once, and every image is processed and downloaded in a ZIP."]],
    limits: ["Very large batches are limited by your device's memory; process a few hundred at a time on phones."],
  },
  "remove-metadata": {
    limits: ["Only image metadata is removed; anything visible in the photo itself (faces, signs, screens) stays."],
  },
  "exif-remover": {
    faq: [["How do I remove location data from a photo?", "Open it here: the GPS position, camera details and dates are removed, and the picture itself isn't changed."]],
    limits: ["Social networks usually strip EXIF themselves, but messaging apps sending files as documents, and email, keep it."],
  },
  "green-screen-remover": {
    faq: [["How do I remove a green screen from a photo?", "Open it; the screen colour is detected from the edges and removed, with green spill cleaned off hair and edges. Download a transparent PNG."]],
  },
  "signature-extractor": {
    faq: [["How do I make a transparent signature image?", "Sign on white paper, photograph it in good light, open it here, and download the PNG with the paper removed."]],
    limits: ["Lined or coloured paper and shadows can leave marks; plain white paper in daylight works best."],
  },
  "color-extractor": {
    faq: [["How do I find the colours used in an image?", "Open it: the main colours are listed by how much of the image they cover, with HEX and RGB codes to copy."]],
    limits: ["Photos have thousands of shades; the tool groups them into the main colours you'd pick by eye."],
  },
  "image-palette": {
    faq: [["Can I get a Tailwind palette from a photo?", "Yes. Choose Tailwind output to get the colours as config you can paste, or CSS variables, SCSS or JSON."]],
    limits: ["Palettes come from the photo's colours; check text contrast before using them for text."],
  },
  "image-split": {
    faq: [["How do I split an image for an Instagram grid?", "Choose the grid preset (3 × 1, 3 × 2, 3 × 3), and post the tiles in reverse order so they line up on your profile."]],
    limits: ["Tiles are equal; if the image doesn't divide evenly, the last pixels are trimmed."],
  },
  "screenshot-stitch-vertical": {
    faq: [["How do I combine screenshots into one long image?", "Open them in order; they're stacked top to bottom at the same width, with an optional gap."]],
    limits: ["Overlapping parts aren't detected; crop repeated content out of each screenshot first."],
  },
  "screenshot-stitch-horizontal": {
    faq: [["How do I put two photos side by side?", "Open both; they're joined left to right at the same height, ready for a before-and-after."]],
    limits: ["Images with very different shapes are scaled to the same height, so a tall one becomes narrow."],
  },
  "sprite-sheet-generator": {
    faq: [["What is a sprite sheet?", "One image holding many small images, such as icons or animation frames, so a page or game loads one file instead of many."]],
    limits: ["Very many large images make a huge sheet; browsers limit canvas size to about 16,000 pixels."],
  },
  "gif-maker": {
    faq: [["How do I make a GIF from pictures?", "Open the images in order, set how long each shows, and download the animated GIF."]],
    limits: ["GIF has only 256 colours per frame, so photos can look grainy; keep GIFs small and short."],
  },
  "images-to-gif": {
    faq: [["Will the GIF play on WhatsApp?", "WhatsApp and most chat apps play GIFs; pick the chat-friendly size so it sends quickly."]],
    limits: ["GIF has only 256 colours per frame, so photos can look grainy."],
  },
  "gif-frames": {
    faq: [["How do I extract frames from a GIF?", "Open it: every frame is drawn in full and saved as a PNG, all in one ZIP."]],
    limits: ["Long GIFs make many files; a 10-second GIF can have 100 or more frames."],
  },
  "favicon-generator": {
    faq: [["Which favicon files does a website need?", "favicon.ico for browsers, a 180 px Apple touch icon, 192 and 512 px icons for Android, and a web manifest. All are made here with the HTML tags."]],
    limits: ["Start from a square image of at least 512 px; small images look blurry as home-screen icons."],
  },
  "image-to-ico": {
    faq: [["How do I convert PNG to ICO?", "Open the PNG, tick the sizes you need (16 to 256 px), and download one .ico containing them all."]],
    limits: ["Detailed images become unreadable at 16 px; simple shapes and letters work best."],
  },
  "app-icon-generator": {
    faq: [["What size should an app icon be?", "Start from 1024 × 1024 px. This makes every size iOS, Android and the Play Store need from it."]],
  },
  "image-compare": {
    faq: [["How do I find differences between two images?", "Open both: changed pixels are highlighted, and the share of the image that changed is reported."]],
    limits: ["Images of different sizes are compared after scaling, so small differences may come from the resizing."],
  },
  "image-to-ascii": {
    faq: [["How do I turn an image into text art?", "Open it, choose the width in characters and a character set, then copy the text or save coloured HTML."]],
    limits: ["Use a monospaced font to view the result, or the picture falls apart."],
  },
  "image-metadata": {
    faq: [["How do I see where a photo was taken?", "Open it: if the camera saved a GPS position, it's shown with the date, camera and settings."]],
    limits: ["Photos sent through WhatsApp, Instagram and most social apps have had their metadata removed."],
  },
  "image-dimensions": {
    faq: [["How do I check an image's size in pixels?", "Open it: you get the width and height, the aspect ratio, and how large it prints at 300 DPI."]],
    limits: ["Print sizes assume the DPI you choose; the image file itself doesn't fix a print size."],
  },
  "screenshot-studio": {
    faq: [["How do I make a screenshot look professional?", "Open it, pick a background and a window frame, add padding and a shadow, and download it at full resolution."]],
    limits: ["One screenshot at a time."],
  },
  "browser-mockup": {
    faq: [["How do I put a screenshot in a browser frame?", "Open the screenshot, type the address to show in the bar, pick light or dark, and download."]],
    limits: ["The frame is a generic browser design, not a copy of any specific browser."],
  },
  "macos-window-frame": {
    faq: [["How do I add a Mac window to a screenshot?", "Open the screenshot, type a title if you want one, and download it with the window bar, rounded corners and shadow."]],
    limits: ["One screenshot at a time."],
  },
  "windows-window-frame": {
    faq: [["How do I add a Windows title bar to a screenshot?", "Open the screenshot, choose light or dark, type the title, and download it framed."]],
    limits: ["One screenshot at a time."],
  },
  "phone-mockup": {
    faq: [["What screenshot size works best?", "A full-screen phone screenshot, around 9:19.5 like most current phones; others are fitted to the screen."]],
    limits: ["The phone is a generic design, not a specific brand's model."],
  },
  "laptop-mockup": {
    faq: [["How do I show my website on a laptop?", "Take a full-width screenshot of the page and open it here; the top of the page fills the laptop screen."]],
    limits: ["The laptop is a generic design, not a specific brand's model."],
  },
  "meme-generator": {
    faq: [["How do I make a meme from my own photo?", "Open the photo, type the top and bottom text, and download. Text wraps and outlines itself so it's readable on any picture."]],
    limits: ["Use pictures you have the right to share."],
  },
  "add-caption": {
    faq: [["How do I add a caption below a photo?", "Type the caption, choose a bar above or below and its colours, and download."]],
    limits: ["The bar makes the image taller; crop it afterwards if a site needs an exact size."],
  },
  "add-text-to-image": {
    faq: [["How do I write text on a photo?", "Type the text, choose the font, size and colour, drag it into place, and add an outline or box so it stands out."]],
    limits: ["Five built-in fonts; your computer's own fonts aren't available."],
  },
  "placeholder-image": {
    faq: [["How do I make a placeholder image of a given size?", "Enter the width and height or pick a preset, set the colours and label, and download a PNG or SVG."]],
    limits: ["Placeholders are meant for mock-ups; replace them before launch."],
  },
  "background-generator": {
    faq: [["Can I make a wallpaper for my phone or desktop?", "Yes. Pick a style and colours, choose the screen size, and download the image, with CSS to use it on a web page."]],
    limits: ["Images are made at the chosen size; pick 4K for large screens."],
  },
  "mesh-gradient-generator": {
    faq: [["What is a mesh gradient?", "A soft blend of several colours spreading from different points, rather than a straight line from one colour to another."]],
    limits: ["Very large PNGs of smooth gradients can show slight banding; add a touch of grain to hide it."],
  },
  "pattern-generator": {
    faq: [["How do I make a repeating background pattern?", "Pick a pattern, its colours and scale, then copy the CSS (with the tile built in) or download a PNG."]],
    limits: ["Patterns are geometric; for photographic textures use the texture generators."],
  },
  "noise-texture-generator": {
    faq: [["Why add noise to a design?", "A little grain makes flat colours and gradients look richer and hides banding in smooth gradients."]],
    limits: ["Noise makes PNGs large; keep tiles small and repeat them with CSS."],
  },
  "text-favicon": {
    faq: [["Can I use an emoji as a favicon?", "Yes. Pick an emoji or type a letter, set the colours, and download the SVG and .ico."]],
    limits: ["Emoji look different on each device; the PNG and ICO files freeze the look from your device."],
  },
  "webcam-photo": {
    faq: [["Are my webcam photos uploaded?", "No. They're taken and kept on this page; download the ones you want."]],
  },
  "image-savings-calculator": {
    faq: [["How much can WebP or AVIF save?", "Typically 25–35% over JPG for WebP and around 50% for AVIF, depending on the images. Enter your traffic to see what that means in bandwidth and cost."]],
    limits: ["Savings are estimates from published studies; compress a sample of your own images to measure exactly."],
  },
};
