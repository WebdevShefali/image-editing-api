// Initialize the Filestack client with your API key
const client = filestack.init("YOUR_FILESTACK_API_KEY_HERE");

// Define product size options with corresponding dimensions (in inches)
const productSpecs = {
  small: { width: 8, height: 10, name: 'Small (8" × 10")' },
  medium: { width: 12, height: 16, name: 'Medium (12" × 16")' },
  large: { width: 18, height: 24, name: 'Large (18" × 24")' },
  xlarge: { width: 24, height: 36, name: 'Extra Large (24" × 36")' },
};

// Get references to DOM elements used for interaction and displaying results
const uploadBtn = document.getElementById("uploadBtn");
const productSize = document.getElementById("productSize");
const validationResults = document.getElementById("validationResults");
const resultsContent = document.getElementById("resultsContent");
const imagePreview = document.getElementById("imagePreview");

// Configure Filestack picker options (controls how the file upload UI behaves)
const pickerOptions = {
  accept: ["image/*"], // Accept only image files
  maxFiles: 1, // Allow only one file per upload
  fromSources: ["local_file_system", "url", "imagesearch"], // Allow upload from computer, URL, or image search
  uploadInBackground: false, // Disable background uploads (wait until upload finishes)

  // Triggered when upload completes successfully
  onUploadDone: (result) => {
    if (result.filesUploaded && result.filesUploaded.length > 0) {
      const uploadedFile = result.filesUploaded[0]; // Get the first uploaded file
      validateDesign(uploadedFile); // Call custom function to validate uploaded design
    }
  },
};

// Add a click event listener to the upload button
// When clicked, it opens the Filestack file picker
uploadBtn.addEventListener("click", () => {
  const picker = client.picker(pickerOptions); // Create a new picker instance with predefined options
  picker.open(); // Open the picker UI for file selection
});

// Helper function to get image dimensions (width & height) from a given image URL
function getImageDimensions(imageUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image(); // Create a new Image object

    // When the image loads successfully, resolve the promise with its dimensions
    img.onload = function () {
      resolve({
        width: this.width,
        height: this.height,
      });
    };
    // If the image fails to load, reject the promise with an error
    img.onerror = function () {
      reject(new Error("Failed to load image"));
    };
    img.src = imageUrl; // Set the image source to trigger loading
  });
}

// Validate the uploaded design against selected product specifications
async function validateDesign(uploadedFile) {
  try {
    // Fetch file metadata (e.g., file size, MIME type) from Filestack
    const metadata = await client.metadata(uploadedFile.handle);

    // Get actual image dimensions (width & height in pixels)
    const dimensions = await getImageDimensions(uploadedFile.url);

    // Combine both metadata and image dimensions into a single object
    const fullMetadata = {
      ...metadata,
      width: dimensions.width,
      height: dimensions.height,
    };

    // Get the product size selected by the user (e.g., small, medium, large)
    const selectedSize = productSize.value;
    // Retrieve the corresponding size details
    const specs = productSpecs[selectedSize];

    // Perform multiple validation checks on the uploaded image
    const validation = {
      fileHandle: uploadedFile.handle, // Unique file identifier from Filestack
      fileUrl: uploadedFile.url, // URL to access the uploaded image
      metadata: fullMetadata, // Combined metadata + dimensions
      specs: specs, // Selected product specs
      checks: {
        resolution: checkResolution(fullMetadata, specs), // Verify if image resolution is sufficient
        fileSize: checkFileSize(metadata.size), // Ensure file size is within allowed limits
        format: checkFormat(metadata.mimetype), // Validate file type (e.g., JPEG, PNG)
        aspectRatio: checkAspectRatio(fullMetadata, specs), // Check if aspect ratio matches the product specs
      },
    };

    // Display validation results in the UI
    displayResults(validation);

    // Show image preview with metadata and validation info
    showPreview(uploadedFile.url, fullMetadata, validation);
  } catch (error) {
    // Handle and log any errors that occur during validation
    console.error("Validation error:", error);
    showError("Failed to validate file. Please try again."); // Show user-friendly error message
  }
}

// Function to check if the uploaded image meets the required print resolution
function checkResolution(metadata, specs) {
  // Calculate required pixel dimensions for high-quality print (300 DPI standard)
  const requiredPixelsWidth = specs.width * 300; // e.g., 8 inches × 300 = 2400 px
  const requiredPixelsHeight = specs.height * 300; // e.g., 10 inches × 300 = 3000 px

  // Get actual uploaded image dimensions (in pixels)
  const actualWidth = metadata.width;
  const actualHeight = metadata.height;

  // Calculate actual DPI (dots per inch) based on image dimensions and print size
  const actualDPIWidth = actualWidth / specs.width;
  const actualDPIHeight = actualHeight / specs.height;
  const actualDPI = Math.min(actualDPIWidth, actualDPIHeight); // Take the lower DPI as the limiting factor

  // Check if the image has at least the required pixel resolution for printing
  const isValid =
    actualWidth >= requiredPixelsWidth && actualHeight >= requiredPixelsHeight;

  let status, message;

  // Assign quality status and feedback message based on actual DPI
  if (actualDPI >= 300) {
    status = "excellent";
    message = `Perfect! Your image has ${Math.round(
      actualDPI
    )} DPI - excellent print quality.`;
  } else if (actualDPI >= 200) {
    status = "good";
    message = `Good quality. Your image has ${Math.round(
      actualDPI
    )} DPI - will print well.`;
  } else if (actualDPI >= 150) {
    status = "fair";
    message = `Acceptable quality. Your image has ${Math.round(
      actualDPI
    )} DPI - may show slight pixelation.`;
  } else {
    status = "poor";
    message = `Low quality. Your image has only ${Math.round(
      actualDPI
    )} DPI. We recommend at least 300 DPI for best results.`;
  }

  // Return a structured result with all relevant details
  return {
    valid: isValid, // Whether image meets minimum resolution requirements
    status: status, // Quality label: excellent, good, fair, poor
    message: message, // User-friendly feedback
    actualDPI: Math.round(actualDPI), // Rounded actual DPI
    requiredDPI: 300, // Standard print DPI
    actualPixels: `${actualWidth} × ${actualHeight}`, // Actual pixel dimensions
    requiredPixels: `${requiredPixelsWidth} × ${requiredPixelsHeight}`, // Required pixel dimensions
  };
}

// Function to check if the uploaded file size is within acceptable limits
function checkFileSize(fileSize) {
  // Define maximum and minimum file size thresholds
  const maxSize = 50 * 1024 * 1024; // 50 MB — upper limit to prevent overly large uploads
  const minSize = 100 * 1024; // 100 KB — lower limit to avoid low-quality or corrupted files

  // Convert bytes to megabytes for a user-friendly display
  const sizeInMB = (fileSize / (1024 * 1024)).toFixed(2);

  // If file size exceeds the maximum limit
  if (fileSize > maxSize) {
    return {
      valid: false,
      message: `File is very large (${sizeInMB}MB). This may slow down processing.`,
      status: "warning", // Indicates a non-critical issue (can still process, but with caution)
    };
  }
  // If file size is smaller than the minimum acceptable size
  else if (fileSize < minSize) {
    return {
      valid: false,
      message: `File is very small (${sizeInMB}MB). This may indicate low quality.`,
      status: "warning", // Warn user that the image might not print well
    };
  }
  // If file size is within acceptable range
  return {
    valid: true,
    message: `File size is good (${sizeInMB}MB).`,
    status: "success", // Indicates everything is fine
  };
}

// Function to check if the uploaded file format is suitable for printing
function checkFormat(mimetype) {
  // List of supported high-quality image formats for printing
  const goodFormats = ["image/jpeg", "image/jpg", "image/png", "image/tiff"];

  // If the uploaded image format is one of the supported ones
  if (goodFormats.includes(mimetype)) {
    return {
      valid: true, // Format is acceptable
      message: `Format (${mimetype}) is suitable for printing.`, // Inform the user that format is good
      status: "success", // Mark as successful validation
    };
  }

  // If the format is not in the preferred list, flag a warning
  return {
    valid: false, // Format not ideal for print
    message: `Format (${mimetype}) will be converted to JPEG for optimal printing.`, // Inform about auto-conversion
    status: "warning", // Non-critical warning
  };
}

// Function to check if the image's aspect ratio matches the selected product's aspect ratio
function checkAspectRatio(metadata, specs) {
  // Calculate the aspect ratio (width ÷ height) of the uploaded image
  const imageRatio = metadata.width / metadata.height;

  // Calculate the aspect ratio of the selected product size
  const productRatio = specs.width / specs.height;
  // Allow a small difference (10%) between the two ratios
  const tolerance = 0.1;

  // Find the absolute difference between image and product ratios
  const ratioDiff = Math.abs(imageRatio - productRatio);

  // If the difference is within the acceptable range, it's a good match
  if (ratioDiff <= tolerance) {
    return {
      valid: true, // Ratios match closely enough
      message: "Image aspect ratio matches the product perfectly.", // Inform user of a perfect fit
      status: "success",
    };
  }

  // If the ratio difference exceeds the tolerance, warn the user
  return {
    valid: false, // Ratios don’t match well
    message:
      "Image aspect ratio differs from product. Some cropping may occur.", // Warn about possible cropping
    status: "warning",
  };
}

// Display validation results to the user
function displayResults(validation) {
  // Destructure validation data for easier access
  const { checks, specs } = validation;
  const resolution = checks.resolution;

  // Default overall status (assume success initially)
  let overallStatus = "success";
  let overallMessage = "Your design is print-ready!";

  // Adjust status and message based on resolution and aspect ratio
  if (resolution.status === "poor") {
    overallStatus = "error"; // Poor quality image
    overallMessage = "Your design needs improvement";
  } else if (resolution.status === "fair" || !checks.aspectRatio.valid) {
    overallStatus = "warning"; // Some quality concerns
    overallMessage = "Your design may have quality issues";
  }

  // Build the main results HTML block dynamically
  let html = `
    <div class="result-${overallStatus}">
      <div class="result-message">${overallMessage}</div>
      <div class="quality-badge quality-${resolution.status}">
        Print Quality: ${
          resolution.status.charAt(0).toUpperCase() + resolution.status.slice(1)
        }
      </div>
      <div class="result-details">
        <ul>
          <li><strong>Resolution:</strong> ${resolution.message}</li>
          <li><strong>Actual Pixels:</strong> ${resolution.actualPixels}</li>
          <li><strong>DPI:</strong> ${resolution.actualDPI} (recommended: ${
    resolution.requiredDPI
  })</li>
          <li><strong>File Size:</strong> ${checks.fileSize.message}</li>
          <li><strong>Format:</strong> ${checks.format.message}</li>
          <li><strong>Aspect Ratio:</strong> ${checks.aspectRatio.message}</li>
        </ul>
      </div>
  `;

  // Add action buttons based on validation outcome
  if (overallStatus === "success" || overallStatus === "warning") {
    // Generate a print-ready URL for checkout
    const printReadyUrl = generatePrintReadyUrl(validation.fileHandle, specs);

    const safeName = encodeURIComponent(specs.name);
    // Provide "Proceed" and "Re-upload" options
    html += `
      <div class="action-buttons">
        <button class="btn-primary" onclick="proceedToCheckout('${printReadyUrl}', '${safeName}')">
          Proceed to Checkout
        </button>
        <button class="btn-secondary" onclick="location.reload()">
          Upload Different File
        </button>
      </div>
    `;
  } else {
    // For poor-quality images, only show re-upload option
    html += `
      <div class="action-buttons">
        <button class="btn-secondary" onclick="location.reload()">
          Upload Higher Quality Image
        </button>
      </div>
    `;
  }
  // Close the main results container
  html += "</div>";

  // Insert the generated HTML into the results section
  resultsContent.innerHTML = html;

  // Make the results section visible
  validationResults.style.display = "block";
}

// Create a print-ready image URL using Filestack’s transformation API
function generatePrintReadyUrl(fileHandle, specs) {
  // Convert inches (or product dimensions) to pixels using 300 DPI (standard print quality)
  const pixelWidth = specs.width * 300; // Width in pixels at 300 DPI
  const pixelHeight = specs.height * 300; // Height in pixels at 300 DPI
  const transformations = [
    // Resize the image to exact product dimensions with cropping to avoid distortion
    `resize=width:${pixelWidth},height:${pixelHeight},fit:crop`,

    // Convert to CMYK for printing, keep JPEG format, disable compression for top quality
    "output=format:jpg,colorspace:cmyk,quality:100,compress:false",
  ].join("/"); // Join transformations into a single Filestack URL path

  return `https://cdn.filestackcontent.com/${transformations}/${fileHandle}`;
}

// Show image preview on the page
function showPreview(imageUrl, metadata, validation) {
  // Create a preview URL using Filestack’s resize transformation (limits the image width to 600px for faster loading)
  const previewUrl = `https://cdn.filestackapi.com/resize=width:600,fit:max/${validation.fileHandle}`;

  const previewImg = document.getElementById("previewImage");

  // If the preview image fails to load
  previewImg.onerror = function () {
    console.error("Failed to load preview image");
    // Try showing the original image as a fallback
    previewImg.src = imageUrl;
  };

  // When the image loads successfully
  previewImg.onload = function () {
    console.log("Preview image loaded successfully");
  };

  // Set the image source to the resized preview URL
  previewImg.src = previewUrl;

  // Show image dimensions (e.g., 2400 × 3000 pixels)
  document.getElementById(
    "imageDimensions"
  ).textContent = `${metadata.width} × ${metadata.height} pixels`;

  // Convert file size to MB and display it
  const fileSizeInMB = (metadata.size / (1024 * 1024)).toFixed(2);
  document.getElementById("imageSize").textContent = `${fileSizeInMB} MB`;

  // Show print quality info
  document.getElementById(
    "printQuality"
  ).textContent = `${validation.checks.resolution.actualDPI} DPI (${validation.checks.resolution.status})`;

  // Finally, make the preview section visible
  imagePreview.style.display = "block";
}

// Display an error message in the results section
function showError(message) {
  // Build the HTML structure for the error message
  resultsContent.innerHTML = `
    <div class="result-error">
      <div class="result-icon">✗</div>
      <div class="result-message">Error</div>
      <div class="result-details">
        <p>${message}</p>
      </div>
      <div class="action-buttons">
        <button class="btn-secondary" onclick="location.reload()">
          Try Again
        </button>
      </div>
    </div>
  `;
  // Make the error message section visible
  validationResults.style.display = "block";
}

// Handle the "Proceed to Checkout" action (currently a placeholder)
function proceedToCheckout(printReadyUrl, productName) {
  console.log("Proceeding to checkout with:");
  console.log("Product:", productName);
  console.log("Print-ready URL:", printReadyUrl);

  alert("Your file has been processed and is ready for printing!");

  // In production, redirect to checkout:
  // window.location.href = `/checkout?file=${encodeURIComponent(printReadyUrl)}&product=${encodeURIComponent(productName)}`;
}
