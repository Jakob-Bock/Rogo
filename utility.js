/**
 * Converts an RGB color value to HSB. Conversion formula
 * adapted from http://en.wikipedia.org/wiki/HSL_color_space.
 * Assumes r, g, and b are contained in the set [0, 255] and
 * returns h, s, and b in the set [0, 360], [0, 100], [0, 100] respectively.
 *
 * @param   {number}  r       The red color value
 * @param   {number}  g       The green color value
 * @param   {number}  b       The blue color value
 * @return  {Array<number>}   The HSB representation [h, s, b]
 */
function rgbToHsb(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    let max = Math.max(r, g, b);
    let min = Math.min(r, g, b);
    let h, s, v = max; // v is brightness/value

    let d = max - min;
    s = max === 0 ? 0 : d / max; // s is saturation

    if (max === min) {
        h = 0; // achromatic
    } else {
        switch (max) {
            case r:
                h = (g - b) / d + (g < b ? 6 : 0);
                break;
            case g:
                h = (b - r) / d + 2;
                break;
            case b:
                h = (r - g) / d + 4;
                break;
        }
        h /= 6;
    }

    // Convert hsb to the desired ranges: h (0-360), s (0-100), b (0-100)
    return [h * 360, s * 100, v * 100];
}

/**
 * Retrieves a CSS variable value, assumes it's an RGB string (e.g., "255 0 0"),
 * and converts it to HSB values based on the desired HSB ranges.
 * @param {string} name The name of the CSS variable (e.g., '--color-text-main').
 * @returns {Array<number>} An array [H, S, B] representing the color in HSB.
 */
function getCSSVariable(name) {
    const rootStyles = getComputedStyle(document.documentElement);
    let cssValue = rootStyles.getPropertyValue(name).trim();

    let rgbValues;
    if (cssValue.startsWith('rgb(')) {
        rgbValues = cssValue.substring(4, cssValue.length - 1).split(',').map(Number);
    } else {
        rgbValues = cssValue.split(" ").map(Number);
    }

    // Convert RGB to HSB using the custom function
    return rgbToHsb(rgbValues[0], rgbValues[1], rgbValues[2]);
}




/**
 * Calculates the greatest common divisor (GCD) of two numbers.
 * @param {number} a
 * @param {number} b
 * @returns {number} The GCD.
 */
function gcd(a, b) {
    return b === 0 ? a : gcd(b, a % b);
}

/**
 * Calculates the simplified aspect ratio of a width and height.
 * @param {number} width
 * @param {number} height
 * @returns {Array<number>} An array containing the simplified width and height.
 */
function calculateAspectRatio(width, height) {
    if (width <= 0 || height <= 0) {
        console.error("Invalid dimensions for aspect ratio calculation:", width, height);
        return [0, 0];
    }
    const commonDivisor = gcd(width, height);
    const simplifiedWidth = width / commonDivisor;
    const simplifiedHeight = height / commonDivisor;
    return [simplifiedWidth, simplifiedHeight];
}

/**
 * Draws a cross shape.
 * @param {number} x The x-coordinate of the center of the cross.
 * @param {number} y The y-coordinate of the center of the cross.
 * @param {number} armWidth The width of the arms of the cross.
 * @param {number} armLength The length of the arms of the cross.
 * @param {number} angleDegrees The angle to rotate the cross.
 * @param {boolean} minus If true, only one rectangle is drawn, creating a minus sign.
 */
function drawCross(x, y, armWidth, armLength, angleDegrees, minus = false) {
    push(); // Start a new drawing state
    translate(x, y); // Move the origin to the center of the cross
    rotate(angleDegrees); // Rotate by the specified angle
    rectMode(CENTER); // Draw rectangles from their center
    rect(0, 0, armWidth, armLength);
    if (!minus) {
        rect(0, 0, armLength, armWidth);
    }
    pop(); // Restore original drawing state
}

/**
 * Calculates the square of the distance between two points.
 * @param {number} x1 The x-coordinate of the first point.
 * @param {number} y1 The y-coordinate of the first point.
 * @param {number} x2 The x-coordinate of the second point.
 * @param {number} y2 The y-coordinate of the second point.
 * @returns {number} The squared distance between the two points.
 */
function distSq(x1, y1, x2, y2) { let dx = x1 - x2; let dy = y1 - y2; return dx * dx + dy * dy; }


/**
 * Calculates and stores grid parameters with fixed padding.
 * @param {number} mult A multiplier for the grid cell size.
 * @returns {object} An object containing the grid parameters.
 */
function calculateGridParameters(mult = 0) {


    gridParams.gridRows = uiElements.offsetSlider.value;
    gridParams.gridCols = uiElements.chaosSlider.value;

    // Set fixed padding values
    gridParams.minPadding = sketchDimensions.width * 0.075;
    gridParams.paddingHorizontal = gridParams.minPadding;
    gridParams.paddingVertical = gridParams.minPadding;

    // Calculate cell size based on available space and fixed padding
    let availableWidth = width - (2 * gridParams.paddingHorizontal);
    let availableHeight = height - (2 * gridParams.paddingVertical);

    gridParams.cellSizeBasedOnWidth = availableWidth / (gridParams.gridCols - 1);
    gridParams.cellSizeBasedOnHeight = availableHeight / (gridParams.gridRows - 1);
    gridParams.cellSize = min(gridParams.cellSizeBasedOnWidth, gridParams.cellSizeBasedOnHeight);

    // Set grid cell size
    if (mult != 0) {
        gridParams.gridCellSize = gridParams.cellSize / 5 / mult;
    } else {
        gridParams.gridCellSize = gridParams.cellSize / 5;
    }

    GRID_CELL_SIZE = gridParams.gridCellSize; // Update global variable

    // Recalculate padding to center the grid
    gridParams.paddingHorizontal = (width - ((gridParams.gridCols - 1) * gridParams.cellSize)) / 2;
    gridParams.paddingVertical = (height - ((gridParams.gridRows - 1) * gridParams.cellSize)) / 2;

    // Calculate pole radius
    gridParams.maxRadius = gridParams.cellSize / 2 * 0.75; // 90% of half the cell size
    gridParams.poleRadius = gridParams.maxRadius;

    return gridParams;
}



/**
 * Sets the line dash pattern for drawing.
 * @param {Array<number>} list An array of numbers specifying the line dash pattern.
 */
function setLineDash(list) {
    drawingContext.setLineDash(list);
}

