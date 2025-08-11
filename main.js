// --- Global State ---
let poles = [];
let ropes = [];
let selectedPoles = [];
let hoverPoles = [];
let currentRopePoints = [];
let selectedRope;

// --- Settings ---
const ropeSettings = {
  numSubsteps: 20,
  ropeThickness: 0.5,
  targetSegmentRestLength: 3,
  minDrawDistSq: 8 * 8,
};

const poleSettings = {
  defaultRadius: 55,
  minRadius: 5,
  maxRadius: 200,
};

const gridSettings = {
  rows: 5,
  cols: 5,
  cellSize: 10,
};

const sketchDimensions = {
  width: 800,
  height: 800,
};

// --- Interaction State ---
const interactionState = {
  modes: ["rope", "pole_adjust"],
  currentMode: "rope",
  draggedJoint: null,
  poleInteractionTarget: null,
  poleDragOffset: null,
  snapModeEnabled: false,
  isDraggingOverTrashcan: false,
  isDragging: false,
  isDrawingRope: false,
  selectionStartX: 0,
  selectionStartY: 0,
  selectionEndX: 0,
  selectionEndY: 0,
  isDraggingSelection: false,
  crosshairToggle: false,
};

const renderState = {
  ropeRenderModes: ["wireframe", "fill"],
  currentRopeRenderModeIndex: 0,
};

// --- UI Elements ---
const uiElements = {
  thresholdSlider: null,
  offsetSlider: null,
  chaosSlider: null,
  strokeSlider: null,
  textSelectedPole: null,
  textSelectedMode: null,
  textSelectedSnap: null,
  textSelectedStatus: null,
  textSelectedInfo: null,
  textSelectedMeta: null,
  textSelectedWireframe: null,
};

let screenBoundsRect;
let trashcan;
let textRadius = 0;
const gridParams = {};

const currentColors = {
  textMain: [210, 10, 20], // dark blue-gray text
  bgMain: [0, 0, 100], // white background
  bgMuted: [10, 10, 95], // light gray background
  border: [0, 0, 80], // medium gray border
  link: [5, 79, 95], // blue links
};

// --- Undo/Redo ---
let undoStack = [];
let redoStack = [];
const MAX_UNDO_STATES = 50;

// --- Main p5.js functions ---

function setup() {
  const container = document.getElementById("canvas");
  let p5canvas = createCanvas(container.offsetWidth, container.offsetHeight);
  p5canvas.parent(container);

  sketchDimensions.width = width;
  sketchDimensions.height = height;

  colorMode(HSB, 360, 100, 100, 1.0);
  angleMode(DEGREES);

  initializeUI();
  initializePoles();
  saveState(); // Save empty stage

  const gridParams = calculateGridParameters(2);

  screenBoundsRect = { xMin: 0, xMax: width, yMin: 0, yMax: height };
  trashcan = { r: 150 };
}

function draw() {
  let currentTension = parseFloat(uiElements.thresholdSlider.value);
  let ropeThickness = parseFloat(uiElements.strokeSlider.value);
  clear();

  handleBackground();
  updatePhysics(currentTension);
  drawPoles();
  drawRopes(ropeThickness);
  drawCreatePoleCrosshair();
  drawSelectionBox();
  drawTrashcan();
  updateUIText();
}

// --- Drawing Functions ---
function handleBackground() {
  if (
    interactionState.snapModeEnabled &&
    interactionState.currentMode === "pole_adjust"
  ) {
    // Draw continuous grid lines
    setLineDash([]);
    stroke(...currentColors.bgMuted, 1);
    strokeWeight(0.25);
    let startX = gridParams.paddingHorizontal % gridSettings.cellSize;
    let startY = gridParams.paddingVertical % gridSettings.cellSize;
    for (let x = startX; x < width; x += gridSettings.cellSize) {
      line(x, 0, x, height);
    }
    for (let y = startY; y < height; y += gridSettings.cellSize) {
      line(0, y, width, y);
    }
    noStroke();
  } else if (interactionState.currentMode === "pole_adjust") {
    background(...currentColors.textMain, 0.025);
    // Draw grid dots
    fill(...currentColors.bgMuted, 1);
    noStroke();
    const dotDiameter = 2;

    // Adjust the starting position for grid dots
    let startX = gridParams.paddingHorizontal % GRID_CELL_SIZE;
    let startY = gridParams.paddingVertical % GRID_CELL_SIZE;

    // Draw grid dots
    for (let x = startX; x < width; x += GRID_CELL_SIZE) {
      for (let y = startY; y < height; y += GRID_CELL_SIZE) {
        ellipse(x, y, dotDiameter, dotDiameter);
      }
    }
  }
}

function updatePhysics(currentTension) {
  for (let rope of ropes) rope.updateSpringiness(currentTension);
  for (let s = 0; s < ropeSettings.numSubsteps; s++) {
    for (let rope of ropes) rope.updatePhysics(poles, screenBoundsRect);
  }
}

function drawPoles() {
  for (let pole of poles) {
    pole.draw();
  }
}

function drawRopes(ropeThickness) {
  for (let rope of ropes) {
    rope.strokeW = ropeThickness;
    rope.draw();
  }
  // sketch line
  if (
    interactionState.currentMode === "rope" &&
    interactionState.isDrawingRope &&
    currentRopePoints.length > 0
  ) {
    stroke(currentColors.link);
    strokeWeight(1.5);
    noFill();
    beginShape();
    for (let p of currentRopePoints) vertex(p.x, p.y);
    vertex(mouseX, mouseY);
    endShape();
  }
}

function drawCreatePoleCrosshair() {
  if (
    keyIsDown(CONTROL) &&
    interactionState.currentMode === "pole_adjust" &&
    !interactionState.crosshairToggle
  ) {
    cursor(CROSS);
    noStroke();
    fill(color(...currentColors.textMain, 0.15));
    if (interactionState.snapModeEnabled) {
      let offsetX = gridParams.paddingHorizontal % gridSettings.cellSize;
      let offsetY = gridParams.paddingVertical % gridSettings.cellSize;
      let targetMousePosX =
        round((mouseX - offsetX) / gridSettings.cellSize) *
          gridSettings.cellSize +
        offsetX;
      let targetMousePosY =
        round((mouseY - offsetY) / gridSettings.cellSize) *
          gridSettings.cellSize +
        offsetY;
      drawCross(targetMousePosX, targetMousePosY, 0.5, 3000, 0);
    } else {
      drawCross(mouseX, mouseY, 0.5, 3000, 0);
    }
  }
}

function drawSelectionBox() {
  if (interactionState.isDraggingSelection) {
    stroke(color(...currentColors.link, 0.25));
    fill(color(...currentColors.link, 0.05));
    strokeWeight(1);
    setLineDash([3, 3]);
    rect(
      min(interactionState.selectionStartX, interactionState.selectionEndX),
      min(interactionState.selectionStartY, interactionState.selectionEndY),
      abs(interactionState.selectionStartX - interactionState.selectionEndX),
      abs(interactionState.selectionStartY - interactionState.selectionEndY)
    );
  }
  setLineDash([]);
  noStroke();
}

function drawTrashcan() {
  if (
    interactionState.currentMode === "rope" &&
    interactionState.draggedJoint
  ) {
    let alpha = map(
      dist(mouseX, mouseY, sketchDimensions.height, sketchDimensions.width),
      0,
      sqrt(
        sketchDimensions.height * sketchDimensions.height +
          sketchDimensions.width * sketchDimensions.width
      ),
      1.0,
      0.25
    );
    fill(...currentColors.textMain, alpha / 4);
    strokeWeight(1);
    if (!interactionState.isDraggingOverTrashcan) {
      setLineDash([3, 3]);
      stroke(...currentColors.link, alpha);
      ellipse(sketchDimensions.width, sketchDimensions.height, trashcan.r);
      setLineDash([0]);
      noStroke();
      drawCross(
        sketchDimensions.width - 30,
        sketchDimensions.height - 30,
        15,
        1,
        45
      );
    } else {
      setLineDash([3, 3]);
      stroke(...currentColors.link, alpha);
      ellipse(sketchDimensions.width, sketchDimensions.height, trashcan.r);
      setLineDash([0]);
      noStroke();
      fill(...currentColors.link, alpha);
      drawCross(
        sketchDimensions.width - 30,
        sketchDimensions.height - 30,
        30,
        1,
        45
      );
    }
  }
}

function updateUIText() {
  if (interactionState.currentMode === "pole_adjust") {
    uiElements.textSelectedMode.textContent = " POLE ADJUSTMENT MODE";
    if (selectedPoles.length > 0) {
      let ids = selectedPoles.map((p) => p.id).join(", ");
      uiElements.textSelectedStatus.innerHTML = selectedPoles[0].isEnabled
        ? " ('d') to toggle <span class=\"text-link\"> ON  </span>"
        : "<span class=\"\"> ('d') to toggle OFF  </span>";
      uiElements.textSelectedMeta.innerHTML =
        "Adjust radius with your scroll wheel <br/> Radius: " +
        textRadius.toFixed(3) +
        "<br/>  Selected Pole(s): " +
        ids;
    } else {
      uiElements.textSelectedMeta.innerHTML = " ";
      uiElements.textSelectedStatus.innerHTML = " <br/> ";
    }
    uiElements.textSelectedInfo.innerHTML =
      "Click pole to select. <br> Shift+Click to multi select <br/> del/backspace to delete <br/> Ctrl+Click to create Pole  ";
    uiElements.textSelectedSnap.innerHTML =
      "('s') Snap to Grid: " +
      (interactionState.snapModeEnabled
        ? '<span class="text-link"> ON  </span>'
        : '<span class=""> OFF  </span>');
  } else {
    uiElements.textSelectedMode.innerHTML = "DRAWING MODE";
    uiElements.textSelectedInfo.innerHTML =
      "Draw some rope around the dots with your mouse. <br/> <br/>";
    uiElements.textSelectedSnap.innerHTML =
      "You can grab the shapes, and drag them to the bottom right to delete them";
    uiElements.textSelectedStatus.innerHTML = " <br/> ";
    uiElements.textSelectedPole.innerHTML = "    ";
    uiElements.textSelectedMeta.innerHTML = "    ";
  }
  if (
    renderState.ropeRenderModes[renderState.currentRopeRenderModeIndex] ===
    "wireframe"
  ) {
    uiElements.textSelectedWireframe.innerHTML =
      "('w') to toggle wireframe: " + '<span class="text-link"> ON </span>';
  } else {
    uiElements.textSelectedWireframe.innerHTML =
      "('w') to toggle wireframe: " + "<span > OFF </span>";
  }
}

// --- UI Initialization ---

function initializeUI() {
  uiElements.thresholdSlider = document.getElementById("threshold-slider");
  uiElements.offsetSlider = document.getElementById("offset-slider");
  uiElements.chaosSlider = document.getElementById("chaos-slider");
  uiElements.strokeSlider = document.getElementById("stroke-slider");

  uiElements.offsetSlider.value = gridSettings.rows;
  uiElements.chaosSlider.value = gridSettings.cols;

  uiElements.thresholdSlider.addEventListener("input", () => {
    document.querySelector(".threshhold-output").textContent =
      uiElements.thresholdSlider.value;
  });
  uiElements.offsetSlider.addEventListener("input", () => {
    document.querySelector(".offset-output").textContent =
      uiElements.offsetSlider.value;
    resetGrid();
  });
  uiElements.chaosSlider.addEventListener("input", () => {
    document.querySelector(".chaos-output").textContent =
      uiElements.chaosSlider.value;
    resetGrid();
  });
  uiElements.strokeSlider.addEventListener("input", () => {
    document.querySelector(".stroke-output").textContent =
      uiElements.strokeSlider.value;
  });

  updateSliderOutputs();

  document.getElementById("ui-reset").addEventListener("click", clearRopes);
  document.getElementById("ui-record").addEventListener("click", resetGrid);
  document.getElementById("ui-download").addEventListener("click", exportAsSVG);
  document.getElementById("ui-undo").addEventListener("click", undoLastAction);
  document.getElementById("ui-redo").addEventListener("click", redoLastAction);

  uiElements.textSelectedPole = document.getElementById("textSelectedPole");
  uiElements.textSelectedMode = document.getElementById("textSelectedMode");
  uiElements.textSelectedSnap = document.getElementById("textSelectedSnap");
  uiElements.textSelectedStatus = document.getElementById("textSelectedStatus");
  uiElements.textSelectedInfo = document.getElementById("textSelectedInfo");
  uiElements.textSelectedMeta = document.getElementById("textSelectedMeta");
  uiElements.textSelectedWireframe = document.getElementById(
    "textSelectedWireframe"
  );
}

function updateSliderOutputs() {
  document.querySelector(".threshhold-output").textContent =
    uiElements.thresholdSlider.value;
  document.querySelector(".offset-output").textContent =
    uiElements.offsetSlider.value;
  document.querySelector(".chaos-output").textContent =
    uiElements.chaosSlider.value;
  document.querySelector(".stroke-output").textContent =
    uiElements.strokeSlider.value;
}

// --- State Management ---

function saveState() {
  const lastSavedState =
    undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
  const currentStateForComparison = { ropes, poles };
  if (
    lastSavedState &&
    areStatesEqual(currentStateForComparison, lastSavedState)
  ) {
    console.log("State has not changed. Not saving.");
    return;
  }
  const stateToSave = {
    ropes: ropes.map((rope) => deepCopyRope(rope)),
    poles: poles.map((pole) => deepCopyPole(pole)),
  };
  undoStack.push(stateToSave);
  if (undoStack.length > MAX_UNDO_STATES) {
    undoStack.shift();
  }
  redoStack.length = 0;
  console.log("Saved state to undo stack.");
  triggerPulse();
}

function saveStateIfCalm() {
  const VELOCITY_THRESHOLD = 0.05;
  const CHECK_INTERVAL = 100;
  const areRopesCalm = () => {
    for (const rope of ropes) {
      for (const joint of rope.joints) {
        if (joint.vel && joint.vel.mag() > VELOCITY_THRESHOLD) {
          return false;
        }
      }
    }
    return true;
  };
  if (areRopesCalm()) {
    saveState();
  } else {
    console.log("Ropes are in motion. Waiting to save...");
    setTimeout(saveStateIfCalm, CHECK_INTERVAL);
  }
}

function undoLastAction() {
  if (undoStack.length > 1) {
    const currentState = undoStack.pop();
    redoStack.push(currentState);
    const stateToRestore = undoStack[undoStack.length - 1];
    ropes = stateToRestore.ropes.map((rope) => deepCopyRope(rope));
    poles = stateToRestore.poles.map((pole) => deepCopyPole(pole));
    console.log("Undo complete.");
    triggerAnimation("ui-undo");
  } else {
    console.log("No more actions to undo.");
  }
}

function redoLastAction() {
  if (redoStack.length > 0) {
    const stateToRedo = redoStack.pop();
    undoStack.push(stateToRedo);
    ropes = stateToRedo.ropes.map((rope) => deepCopyRope(rope));
    poles = stateToRedo.poles.map((pole) => deepCopyPole(pole));
    console.log("Redo complete.");
    triggerAnimation("ui-redo");
  } else {
    console.log("No more actions to redo.");
  }
}

function clearRopes() {
  ropes = [];
  saveState();
}

// --- Pole and Grid Management ---

function resetGrid() {
  calculateGridParameters();
  initializePoles();
}

function addPole(x, y) {
  const newPole = new Pole(x, y, gridParams.poleRadius);
  newPole.isEnabled = true;
  newPole.id = poles.length;
  newPole.lastSelected = false;
  poles.push(newPole);
}

function deletePoles(polesToDelete) {
  const polesToRemove = Array.isArray(polesToDelete)
    ? polesToDelete
    : [polesToDelete];
  poles = poles.filter((pole) => !polesToRemove.includes(pole));
}

function initializePoles() {
  poles = [];
  console.log("Poles initialized");
  const gridParams = calculateGridParameters();
  for (let r = 0; r < gridParams.gridRows; r++) {
    for (let c = 0; c < gridParams.gridCols; c++) {
      let x = gridParams.paddingHorizontal + c * gridParams.cellSize;
      let y = gridParams.paddingVertical + r * gridParams.cellSize;
      addPole(x, y);
    }
  }
}

// --- Event Handlers ---

function mousePressed() {
  if (mouseButton !== LEFT) return;
  if (mouseX < 0 || mouseX > width || mouseY < 0 || mouseY > height) {
    return;
  }

  // --- Rope Mode Mouse Press ---
  if (interactionState.currentMode === "rope") {
    let minDistSq = Infinity;
    let closestJoint = null;
    let grabRadius = poleSettings.defaultRadius * 0.5;
    let grabRadiusSq = grabRadius * grabRadius;

    selectedRope = null;
    for (let rope of ropes) {
      rope.selected = false;
    }

    for (let rope of ropes) {
      for (let joint of rope.joints) {
        if (!joint.pos) continue;
        let dSq = distSq(mouseX, mouseY, joint.pos.x, joint.pos.y);
        if (dSq < grabRadiusSq && dSq < minDistSq) {
          minDistSq = dSq;
          closestJoint = joint;
          selectedRope = rope;
        }
      }
    }

    interactionState.draggedJoint = closestJoint;

    if (interactionState.draggedJoint) {
      if (selectedRope) {
        selectedRope.selected = true;
      }
    } else {
      interactionState.isDrawingRope = true;
      currentRopePoints = [createVector(mouseX, mouseY)];
    }
  }
  // --- Pole Adjust Mode Mouse Press ---
  else if (interactionState.currentMode === "pole_adjust") {
    let clickedOnPole = null;

    for (let i = poles.length - 1; i >= 0; i--) {
      let pole = poles[i];
      pole.lastSelected = false;
      if (!pole.pos) continue;
      if (dist(mouseX, mouseY, pole.pos.x, pole.pos.y) < pole.radius + 5) {
        clickedOnPole = pole;
        pole.lastSelected = true;
        textRadius = pole.radius;
        break;
      }
    }

    if (clickedOnPole) {
      if (keyIsDown(SHIFT)) {
        const index = selectedPoles.indexOf(clickedOnPole);
        if (index > -1) {
          selectedPoles.splice(index, 1);
        } else {
          selectedPoles.push(clickedOnPole);
        }
        interactionState.poleInteractionTarget = null;
        interactionState.poleDragOffset = null;
      } else {
        if (!selectedPoles.includes(clickedOnPole)) {
          selectedPoles = [clickedOnPole];
        }
        interactionState.poleInteractionTarget = clickedOnPole;
        interactionState.poleDragOffset = p5.Vector.sub(
          clickedOnPole.pos,
          createVector(mouseX, mouseY)
        );
      }
    } else {
      if (!keyIsDown(SHIFT)) {
        selectedPoles = [];
      }
      interactionState.poleInteractionTarget = null;
      interactionState.poleDragOffset = null;

      if (!interactionState.isDragging) {
        interactionState.selectionStartX = mouseX;
        interactionState.selectionStartY = mouseY;
        interactionState.isDraggingSelection = true;
      }

      if (keyIsDown(CONTROL)) {
        if (interactionState.snapModeEnabled) {
          let offsetX = gridParams.paddingHorizontal % gridSettings.cellSize;
          let offsetY = gridParams.paddingVertical % gridSettings.cellSize;
          let targetMousePosX =
            round((mouseX - offsetX) / gridSettings.cellSize) *
              gridSettings.cellSize +
            offsetX;
          let targetMousePosY =
            round((mouseY - offsetY) / gridSettings.cellSize) *
              gridSettings.cellSize +
            offsetY;
          addPole(targetMousePosX, targetMousePosY);
        } else {
          addPole(mouseX, mouseY);
        }
      }
    }
  }
}

function mouseDragged() {
  if (mouseButton !== LEFT) return;
  interactionState.isDraggingOverTrashcan = false;
  interactionState.isDragging = true;

  // --- Rope Mode Mouse Drag ---
  if (interactionState.currentMode === "rope") {
    if (interactionState.draggedJoint) {
      if (
        dist(mouseX, mouseY, sketchDimensions.width, sketchDimensions.height) <
        trashcan.r / 2
      ) {
        interactionState.isDraggingOverTrashcan = true;
      }
    } else if (interactionState.isDrawingRope && currentRopePoints.length > 0) {
      let currentPoint = createVector(mouseX, mouseY);
      let lastPoint = currentRopePoints[currentRopePoints.length - 1];
      if (
        distSq(currentPoint.x, currentPoint.y, lastPoint.x, lastPoint.y) >
        ropeSettings.minDrawDistSq
      ) {
        currentRopePoints.push(currentPoint);
      }
    }
  }
  // --- Pole Adjust Mode Mouse Drag ---
  else if (
    interactionState.currentMode === "pole_adjust" &&
    interactionState.poleInteractionTarget &&
    interactionState.poleDragOffset
  ) {
    cursor(MOVE);
    interactionState.crosshairToggle = true;

    const leaderOriginalX = interactionState.poleInteractionTarget.pos.x;
    const leaderOriginalY = interactionState.poleInteractionTarget.pos.y;
    let newLeaderRawX = mouseX + interactionState.poleDragOffset.x;
    let newLeaderRawY = mouseY + interactionState.poleDragOffset.y;
    let finalNewLeaderX, finalNewLeaderY;

    if (interactionState.snapModeEnabled) {
      let offsetX = gridParams.paddingHorizontal % gridSettings.cellSize;
      let offsetY = gridParams.paddingVertical % gridSettings.cellSize;
      finalNewLeaderX =
        round((newLeaderRawX - offsetX) / gridSettings.cellSize) *
          gridSettings.cellSize +
        offsetX;
      finalNewLeaderY =
        round((newLeaderRawY - offsetY) / gridSettings.cellSize) *
          gridSettings.cellSize +
        offsetY;
    } else {
      finalNewLeaderX = newLeaderRawX;
      finalNewLeaderY = newLeaderRawY;
    }

    const deltaX = finalNewLeaderX - leaderOriginalX;
    const deltaY = finalNewLeaderY - leaderOriginalY;

    if (selectedPoles && selectedPoles.length > 0) {
      for (let i = 0; i < selectedPoles.length; i++) {
        const pole = selectedPoles[i];
        pole.pos.x += deltaX;
        pole.pos.y += deltaY;
      }
    }
  }

  // --- Bounding Box Selection ---
  if (
    interactionState.currentMode === "pole_adjust" &&
    interactionState.isDraggingSelection
  ) {
    interactionState.selectionEndX = mouseX;
    interactionState.selectionEndY = mouseY;
    let rX = min(
      interactionState.selectionStartX,
      interactionState.selectionEndX
    );
    let rY = min(
      interactionState.selectionStartY,
      interactionState.selectionEndY
    );
    let rW = abs(
      interactionState.selectionStartX - interactionState.selectionEndX
    );
    let rH = abs(
      interactionState.selectionStartY - interactionState.selectionEndY
    );

    if (!keyIsDown(SHIFT)) {
      selectedPoles = [];
    }
    hoverPoles = [];

    for (let pole of poles) {
      if (
        pole.pos.x >= rX &&
        pole.pos.x <= rX + rW &&
        pole.pos.y >= rY &&
        pole.pos.y <= rY + rH
      ) {
        if (!hoverPoles.includes(pole)) {
          hoverPoles.push(pole);
        }
      }
    }
  }
}

function mouseReleased() {
  if (mouseButton !== LEFT) return;
  cursor(ARROW);
  if (interactionState.crosshairToggle) {
    interactionState.crosshairToggle = false;
  }
  if (interactionState.isDragging) {
    interactionState.isDragging = false;
  }
  hoverPoles = [];

  // --- Bounding Box Selection Logic ---
  if (interactionState.isDraggingSelection) {
    interactionState.selectionEndX = mouseX;
    interactionState.isDraggingSelection = false;
    let rX = min(
      interactionState.selectionStartX,
      interactionState.selectionEndX
    );
    let rY = min(
      interactionState.selectionStartY,
      interactionState.selectionEndY
    );
    let rW = abs(
      interactionState.selectionStartX - interactionState.selectionEndX
    );
    let rH = abs(
      interactionState.selectionStartY - interactionState.selectionEndY
    );

    if (!keyIsDown(SHIFT)) {
      selectedPoles = [];
    }

    for (let pole of poles) {
      if (
        pole.pos.x >= rX &&
        pole.pos.x <= rX + rW &&
        pole.pos.y >= rY &&
        pole.pos.y <= rY + rH
      ) {
        if (!selectedPoles.includes(pole)) {
          selectedPoles.push(pole);
        }
      }
    }
  }

  // --- Rope Deleting and Drawing ---
  if (interactionState.currentMode === "rope") {
    if (
      interactionState.draggedJoint &&
      interactionState.isDraggingOverTrashcan
    ) {
      for (let i = ropes.length - 1; i >= 0; i--) {
        if (ropes[i].joints.includes(interactionState.draggedJoint)) {
          ropes.splice(i, 1);
          for (let j = i; j < ropes.length; j++) ropes[j].id = j;
          break;
        }
      }
      saveStateIfCalm();
    } else if (interactionState.isDrawingRope) {
      if (currentRopePoints.length >= 2) {
        let newRope = new Rope(
          ropes.length,
          currentRopePoints,
          parseFloat(uiElements.thresholdSlider.value),
          0.97
        );
        if (newRope.joints && newRope.joints.length > 0) ropes.push(newRope);
      }
      saveStateIfCalm();
    }
    interactionState.isDrawingRope = false;
    currentRopePoints = [];
    interactionState.draggedJoint = null;
    interactionState.isDraggingOverTrashcan = false;
  } else if (interactionState.currentMode === "pole_adjust") {
    interactionState.poleDragOffset = null;
    saveState();
  }
}

function keyPressed() {
  if (key === "w" || key === "W") {
    renderState.currentRopeRenderModeIndex =
      (renderState.currentRopeRenderModeIndex + 1) %
      renderState.ropeRenderModes.length;
  } else if (key === "e" || key === "E") {
    toggleInteractionMode();
  } else if (interactionState.currentMode === "pole_adjust") {
    if ((key === "d" || key === "D") && selectedPoles.length > 0) {
      for (let pole of selectedPoles) {
        pole.isEnabled = !pole.isEnabled;
      }
    }
    if (keyCode == 8 || keyCode == 46) {
      if (selectedPoles.length > 0) {
        deletePoles(selectedPoles);
        selectedPoles = [];
      }
    }
    if (key === "s" || key === "S")
      interactionState.snapModeEnabled = !interactionState.snapModeEnabled;
    if (key === "a" || key === "A") {
      if (selectedPoles.length === poles.length) {
        selectedPoles = [];
      } else {
        selectedPoles = [...poles];
      }
    }
  }
  if (key === "o" || key === "O") {
    exportAsSVG();
  }
  if (key === "i" || key === "I") {
    saveState();
  }
  if (key === "z" || key === "Z") {
    undoLastAction();
  }
  if (key === "y" || key === "Y") {
    redoLastAction();
  }
}

function mouseWheel(event) {
  if (
    interactionState.currentMode === "rope" &&
    mouseX > trashcan.x &&
    mouseX < trashcan.x + trashcan.w &&
    mouseY > trashcan.y &&
    mouseY < trashcan.y + trashcan.h
  ) {
    return false;
  }

  if (
    interactionState.currentMode === "pole_adjust" &&
    selectedPoles.length > 0
  ) {
    let scrollAmount = event.delta * -0.025;
    for (let pole of selectedPoles) {
      let newRadius = pole.radius + scrollAmount;
      pole.radius = max(newRadius, poleSettings.minRadius);
      if (pole.lastSelected) {
        textRadius = pole.radius;
      }
    }
    return false;
  }
  return true;
}

// --- Other Functions ---

function toggleInteractionMode() {
  let currentIndex = interactionState.modes.indexOf(
    interactionState.currentMode
  );
  currentIndex = (currentIndex + 1) % interactionState.modes.length;
  interactionState.currentMode = interactionState.modes[currentIndex];
  interactionState.draggedJoint = null;
  interactionState.isDrawingRope = false;
  currentRopePoints = [];
  interactionState.poleInteractionTarget = null;
  interactionState.poleDragOffset = null;
  interactionState.isDraggingOverTrashcan = false;
  saveState();
}

function exportAsSVG() {
  let svgGfx = createGraphics(
    sketchDimensions.width,
    sketchDimensions.height,
    SVG
  );
  svgGfx.colorMode(HSB, 360, 100, 100, 1.0);
  for (let rope of ropes) {
    fill(currentColors.textMain);
    stroke(currentColors.textMain);
    rope.draw(svgGfx);
  }
  let currentTime = Date.now();
  let filename = "rogo_" + currentTime + ".svg";
  save(svgGfx, filename);
}

// --- Deep Copy Functions ---
function deepCopyPole(originalPole) {
  if (!originalPole) return null;
  const copiedPole = new Pole(
    originalPole.pos.x,
    originalPole.pos.y,
    originalPole.radius
  );
  copiedPole.isEnabled = originalPole.isEnabled;
  copiedPole.isSelected = originalPole.isSelected;
  copiedPole.lastSelected = originalPole.lastSelected;
  copiedPole.id = originalPole.id;
  return copiedPole;
}

function deepCopyRope(originalRope) {
  if (!originalRope) return null;
  const copiedRope = new Rope(
    originalRope.id,
    originalRope.joints.map((joint) => joint.pos.copy()),
    originalRope.springiness,
    originalRope.jointDamping
  );
  copiedRope.strokeW = originalRope.strokeW;
  copiedRope.selected = originalRope.selected;
  copiedRope.inverted = originalRope.inverted;
  const jointMap = new Map();
  copiedRope.joints = originalRope.joints.map((originalJoint) => {
    const copiedJoint = new SpringJoint(
      originalJoint.pos.copy(),
      originalJoint.vel.copy(),
      originalJoint.mass
    );
    copiedJoint.baseDamping = originalJoint.baseDamping;
    jointMap.set(originalJoint, copiedJoint);
    return copiedJoint;
  });
  for (let i = 0; i < originalRope.joints.length; i++) {
    const originalJoint = originalRope.joints[i];
    const copiedJoint = copiedRope.joints[i];
    copiedJoint.connections = [];
    for (const conn of originalJoint.connections) {
      const connectedOriginalJoint = conn[0];
      const connectedCopiedJoint = jointMap.get(connectedOriginalJoint);
      if (connectedCopiedJoint) {
        copiedJoint.addConnection(
          connectedCopiedJoint,
          conn[1],
          conn[2],
          conn[3]
        );
      }
    }
  }
  return copiedRope;
}

function areStatesEqual(state1, state2) {
  const DISTANCE_THRESHOLD = 0.75;
  const THRESHOLD_SQUARED = DISTANCE_THRESHOLD * DISTANCE_THRESHOLD;
  if (
    state1.ropes.length !== state2.ropes.length ||
    state1.poles.length !== state2.poles.length
  ) {
    return false;
  }
  for (let i = 0; i < state1.ropes.length; i++) {
    const rope1 = state1.ropes[i];
    const rope2 = state2.ropes[i];
    if (rope1.joints.length !== rope2.joints.length) return false;
    for (let j = 0; j < rope1.joints.length; j++) {
      const joint1 = rope1.joints[j];
      const joint2 = rope2.joints[j];
      const dx = joint1.pos.x - joint2.pos.x;
      const dy = joint1.pos.y - joint2.pos.y;
      if (dx * dx + dy * dy > THRESHOLD_SQUARED) return false;
    }
  }
  for (let i = 0; i < state1.poles.length; i++) {
    const pole1 = state1.poles[i];
    const pole2 = state2.poles[i];
    const dx = pole1.pos.x - pole2.pos.x;
    const dy = pole1.pos.y - pole2.pos.y;
    if (dx * dx + dy * dy > THRESHOLD_SQUARED) return false;
    if (pole1.radius !== pole2.radius || pole1.isEnabled !== pole2.isEnabled)
      return false;
  }
  return true;
}

function triggerPulse() {
  const blob = document.getElementById("ui-undo");
  blob.classList.add("is-pulsing");
  blob.addEventListener(
    "animationend",
    () => {
      blob.classList.remove("is-pulsing");
    },
    { once: true }
  );
}

function triggerAnimation(element) {
  const animator = document.getElementById(element);
  animator.classList.add("is-active");
  animator.addEventListener(
    "animationend",
    () => {
      animator.classList.remove("is-active");
    },
    { once: true }
  );
}
