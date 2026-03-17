// lerp not quite working to smooth animation

let currentStep = 0;  // Track which position we're at (0-25)

function setup() {
  createCanvas(600, 600);
  textFont('Courier New');  // web-safe monospace font
  // No noLoop() needed - we'll just use a fixed rotation angle
}

function draw() {
  background(255);
  
  // Parameters
  let centerX = width / 2;
  let centerY = height / 2;
  let radius = 200;
  let tickLength = 30;
  let numTicks = 26;
  let textOffset = 50;
  
  // Calculate rotation based on current step
  // Each step is 1/26 of a full rotation (TWO_PI / 26)
  let rotationAngle = currentStep * (TWO_PI / 26);
  
  // Draw the main circle
  noFill();
  stroke(0);
  strokeWeight(2);
  circle(centerX, centerY, radius * 2);
  
   // Add after drawing the circle, before the for loop
  let originalLetter = String.fromCharCode(65);
  textSize(30);
//  text("Original top: " + originalLetter, centerX, 200);

  // Set text properties
  textAlign(CENTER, CENTER);
  textSize(20);
  fill(0);
  
  // Draw tick marks AND letters
 
  text("Shift " + str((26 - currentStep) % 26) + ", A is encoded as " + String.fromCharCode(65 + (26 - currentStep) % 26), 200, 15);
  
  strokeWeight(3);
  for (let k = 0; k < numTicks; k++) {
    // Convert counter to letter A–Z
    let letter = String.fromCharCode(65 + k);
    textSize(25);  
//   text("Original top: " + letter, centerX, 200);
    textSize(20);
    
    // Add rotationAngle based on current step
    let angle = (TWO_PI * k / numTicks) - HALF_PI + rotationAngle;

    if (k == 0 || (k + currentStep) % 26 == 0) {    
      stroke("red");
      fill("red");
    }
    else {
      stroke(0);
      fill(0);
    }
    
    // Tick marks
    let x1 = centerX + radius * cos(angle);
    let y1 = centerY + radius * sin(angle);
    let x2 = centerX + (radius - tickLength) * cos(angle);
    let y2 = centerY + (radius - tickLength) * sin(angle);
    line(x2, y2, x1, y1);   
 //   let oldTextX = 0;
 //   let oldTextY = 0;
    let textX = centerX + (radius + textOffset) * cos(angle);
    let textY = centerY + (radius + textOffset) * sin(angle);
    let oldTextX = textX;
    let oldTextY = textY;
 
    // Position text outside the circle
    if (k == 0 || (k + currentStep) % 26 == 0) {    
      text(letter, textX, textY); 
    }
    else {
 //     oldTextX = textX;
 //     oldTextY = textY;
      textX = centerX + (radius + textOffset) * cos(angle);
      textY = centerY + (radius + textOffset) * sin(angle);
 //     textX = lerp(oldTextX, textX, 0.01);
 //     textY = lerp(oldTextY, textY, 0.01);
      text(letter, textX, textY);
    }
  }
}

function mousePressed() {
  currentStep = (currentStep - 1 + 26) % 26;  // +26 handles negative wrap
}

function keyPressed() {
  if (key === 'b' || key === 'B') {
    // Increment step by 1, wrapping back to 0 after 25
    currentStep = (currentStep + 1) % 26;
  }
}


