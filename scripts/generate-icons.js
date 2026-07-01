// Run this script with Node.js to generate PNG icons from the SVG
// Usage: node scripts/generate-icons.js
// Requires: npm install sharp

const fs = require('fs');
const path = require('path');

async function generateIcons() {
  try {
    const sharp = require('sharp');
    const svgPath = path.join(__dirname, '..', 'icons', 'icon.svg');
    const svgBuffer = fs.readFileSync(svgPath);

    const sizes = [16, 48, 128];

    for (const size of sizes) {
      await sharp(svgBuffer)
        .resize(size, size)
        .png()
        .toFile(path.join(__dirname, '..', 'icons', `icon${size}.png`));
      console.log(`Generated icon${size}.png`);
    }

    console.log('All icons generated successfully!');
  } catch (err) {
    if (err.code === 'MODULE_NOT_FOUND') {
      console.log('Creating simple canvas-based icons...');
      createFallbackIcons();
    } else {
      console.error('Error:', err);
    }
  }
}

function createFallbackIcons() {
  // Create minimal valid PNG files as placeholders
  // These are 1-color purple squares - replace with real icons for production
  const { createCanvas } = require('canvas');

  const sizes = [16, 48, 128];
  for (const size of sizes) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');

    // Gradient background
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, '#6c63ff');
    gradient.addColorStop(1, '#48c6ef');

    // Rounded rect
    const radius = size * 0.22;
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(size - radius, 0);
    ctx.quadraticCurveTo(size, 0, size, radius);
    ctx.lineTo(size, size - radius);
    ctx.quadraticCurveTo(size, size, size - radius, size);
    ctx.lineTo(radius, size);
    ctx.quadraticCurveTo(0, size, 0, size - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Text
    ctx.fillStyle = 'white';
    ctx.font = `bold ${size * 0.3}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('</>', size / 2, size * 0.45);

    ctx.font = `${size * 0.2}px sans-serif`;
    ctx.fillText('AI', size / 2, size * 0.72);

    const buffer = canvas.toBuffer('image/png');
    fs.writeFileSync(path.join(__dirname, '..', 'icons', `icon${size}.png`), buffer);
    console.log(`Generated icon${size}.png (${size}x${size})`);
  }
}

generateIcons();
