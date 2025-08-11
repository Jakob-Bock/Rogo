class SpringJoint {
  constructor(pos, vel, mass) {
    this.pos = pos.copy();
    this.vel = vel.copy();
    this.mass = mass;
    this.connections = [];
    this.baseDamping = 0.975;
  }
  applyForce(force) {
    this.vel.add(p5.Vector.div(force, this.mass));
  }
  resolve() {
    for (let n = 0; n < this.connections.length; n++) {
      let neighbor = this.connections[n][0];
      let restLength = this.connections[n][1];
      let springiness = this.connections[n][2];
      let difference = p5.Vector.sub(neighbor.pos, this.pos);
      let currentLength = difference.mag();
      if (currentLength === 0) currentLength = 0.0001;
      let extension = currentLength - restLength;
      let springForceMagnitude = springiness * extension;
      let springForce = difference
        .copy()
        .normalize()
        .mult(springForceMagnitude);
      this.applyForce(springForce);
      neighbor.applyForce(p5.Vector.mult(springForce, -1));
    }
  }
  update() {
    this.pos.add(this.vel);
    this.vel.mult(this.baseDamping);
  }
  addConnection(joint, length, springiness, dampingFactor) {
    this.connections.push([joint, length, springiness, dampingFactor]);
  }
  bounce(friction, xMin, xMax, yMin, yMax) {
    if (this.pos.x < xMin) {
      this.pos.x = xMin;
      this.vel.x *= -friction;
    } else if (this.pos.x > xMax) {
      this.pos.x = xMax;
      this.vel.x *= -friction;
    }
    if (this.pos.y < yMin) {
      this.pos.y = yMin;
      this.vel.y *= -friction;
    } else if (this.pos.y > yMax) {
      this.pos.y = yMax;
      this.vel.y *= -friction;
    }
  }
}

class Rope {
  constructor(id, pathPoints, initialSpringiness, jointDamping) {
    this.id = id;
    this.joints = [];
    this.springiness = initialSpringiness;
    this.jointDamping = jointDamping;
    this.strokeW = 6;
    this.selected = false;
    this.inverted;

    if (!pathPoints || pathPoints.length < 2) return;
    for (let p of pathPoints) {
      let joint = new SpringJoint(
        p,
        createVector(random(-0.5, 0.5), random(-0.5, 0.5)),
        1
      );
      joint.baseDamping = this.jointDamping;
      this.joints.push(joint);
    }

    let numJoints = this.joints.length;
    for (let i = 0; i < numJoints; i++) {
      let jointA = this.joints[i];
      let jointB = this.joints[(i + 1) % numJoints];
      jointA.addConnection(
        jointB,
        ropeSettings.targetSegmentRestLength,
        this.springiness,
        0.1
      );
    }
  }

  updateSpringiness(newSpringiness) {
    this.springiness = newSpringiness;
    for (let joint of this.joints) {
      for (let conn of joint.connections) {
        conn[2] = this.springiness;
      }
    }
  }

  updatePhysics(currentPoles, screenBounds) {
    for (let joint of this.joints) {
      // Apply gravity force to each joint
      // joint.applyForce(p5.Vector.mult(gravity, joint.mass)); // Gravity acts on mass

      joint.resolve();
    }
    for (let joint of this.joints) {
      if (
        interactionState.draggedJoint === joint &&
        mouseIsPressed &&
        mouseButton === LEFT &&
        interactionState.currentMode === "rope"
      ) {
        joint.pos.set(mouseX, mouseY);
        joint.vel.set(0, 0);
      } else {
        joint.update();
      }
      for (let pole of currentPoles) {
        if (!pole.isEnabled) continue;
        let d = p5.Vector.dist(joint.pos, pole.pos);
        if (d < pole.radius && d > 0.001) {
          // Repel the joint from the pole's surface
          let offset = p5.Vector.sub(joint.pos, pole.pos);
          offset.setMag(pole.radius);
          joint.pos = p5.Vector.add(pole.pos, offset);

          // Reflect the joint's velocity
          let normal = offset.copy().normalize();
          let vn = joint.vel.dot(normal);
          if (vn < 0) {
            joint.vel.sub(p5.Vector.mult(normal, vn * 1.8)); // 1.8 is the coefficient of restitution
          }
        }
      }
      joint.bounce(
        0.5,
        screenBounds.xMin,
        screenBounds.xMax,
        screenBounds.yMin,
        screenBounds.yMax
      );
    }
  }

  draw(g) {
    g = g || window;

    let alpha = 0.9;
    let currentRenderMode =
      renderState.ropeRenderModes[renderState.currentRopeRenderModeIndex];

    if (this.joints.length === 0) return;
    setLineDash([]);

    if (currentRenderMode === "wireframe") {
      // Apply RGB color with alpha to stroke
      g.stroke(...currentColors.textMain, alpha * 255); // Alpha for p5.SVG is 0-255
      g.strokeWeight(this.strokeW);
      g.noFill();

      if (this.joints.length === 1) {
        g.ellipse(
          this.joints[0].pos.x,
          this.joints[0].pos.y,
          this.strokeW,
          this.strokeW
        );
      } else if (this.joints.length === 2) {
        g.line(
          this.joints[0].pos.x,
          this.joints[0].pos.y,
          this.joints[1].pos.x,
          this.joints[1].pos.y
        );
      } else {
        g.beginShape();
        g.curveVertex(
          this.joints[this.joints.length - 1].pos.x,
          this.joints[this.joints.length - 1].pos.y
        );
        for (let joint of this.joints) {
          g.curveVertex(joint.pos.x, joint.pos.y);
          // if (renderDots || true) {
          //     g.ellipse(joint.pos.x, joint.pos.y, 2, 2)
          // }
        }
        g.curveVertex(this.joints[0].pos.x, this.joints[0].pos.y);
        g.curveVertex(this.joints[1].pos.x, this.joints[1].pos.y);
        g.endShape();
      }
    } else {
      // 'fill' mode
      if (interactionState.currentMode === "pole_adjust") {
        g.fill(...currentColors.textMain, alpha * 0.25); // Apply RGB with reduced alpha
        g.stroke(...currentColors.textMain, alpha * 0.25); // Apply RGB with reduced alpha
      } else {
        g.fill(...currentColors.textMain, alpha * 255); // Apply RGB color with alpha
        g.stroke(...currentColors.textMain, alpha * 255); // Apply RGB color with alpha
        g.strokeWeight(this.strokeW);
        if (this.selected) {
          // setLineDash([3, 3]);
          // // g.fill(...currentColors.textMain, alpha * 0.5); // Apply RGB color with alpha
          // g.stroke(...currentColors.textMain, alpha * 0.5); // Apply RGB color with alpha
        }
        if (this.inverted) {
          g.fill(...currentColors.bgMain, alpha * 255); // Apply RGB color with alpha
          g.stroke(...currentColors.bgMain, alpha * 255); // Apply RGB color with alpha
          if (this.selected) {
            setLineDash([3, 3]);
            // g.fill(...currentColors.bgMain, alpha * 0.5); // Apply RGB color with alpha
            g.stroke(...currentColors.textMain, alpha * 0.5); // Apply RGB color with alpha
          }
        }
      }

      if (this.joints.length === 1) {
        g.ellipse(
          this.joints[0].pos.x,
          this.joints[0].pos.y,
          this.strokeW * 1.5,
          this.strokeW * 1.5
        );
      } else if (this.joints.length === 2) {
        let p1 = this.joints[0].pos;
        let p2 = this.joints[1].pos;
        let thickness = max(this.strokeW, 1.5);
        let angle = atan2(p2.y - p1.y, p2.x - p1.x);
        let dxOffset = (thickness / 2) * sin(angle);
        let dyOffset = (thickness / 2) * cos(angle);
        g.beginShape();
        g.vertex(p1.x + dxOffset, p1.y - dyOffset);
        g.vertex(p2.x + dxOffset, p2.y - dyOffset);
        g.vertex(p2.x - dxOffset, p2.y + dyOffset);
        g.vertex(p1.x - dxOffset, p1.y + dyOffset);
        g.endShape(CLOSE);
      } else {
        g.beginShape();
        g.curveVertex(
          this.joints[this.joints.length - 1].pos.x,
          this.joints[this.joints.length - 1].pos.y
        );
        for (let joint of this.joints) {
          g.curveVertex(joint.pos.x, joint.pos.y);
        }
        g.curveVertex(this.joints[0].pos.x, this.joints[0].pos.y);
        g.curveVertex(this.joints[1].pos.x, this.joints[1].pos.y);
        g.endShape(CLOSE);
      }
    }
  }
}

class Pole {
  constructor(x, y, radius) {
    this.pos = createVector(x, y);
    this.radius = radius;
    this.isEnabled = true;
    this.isSelected = false;
    this.lastSelected = false;
    this.id;
  }

  draw() {
    let foundClosestPole = false;
    setLineDash([]); // CORE FIX: Reset dash style to solid for each pole at the start.
    let currentPoleStrokeWeight = 1.5; // Default strokeWeight
    let isSelected = selectedPoles.includes(this);
    let isHovered = hoverPoles.includes(this);
    let isPrimaryInteraction = this === interactionState.poleInteractionTarget;
    let poleFillColor;
    let poleStrokeColor = null; // null means noStroke() will be called
    let closestPole = false;

    // --- Pole drawing logic for 'pole_adjust' mode ---
    if (interactionState.currentMode === "pole_adjust") {
      if (!interactionState.isDraggingSelection) {
        if (dist(mouseX, mouseY, this.pos.x, this.pos.y) < this.radius + 5) {
          closestPole = true;
          foundClosestPole = true;
        }
        interactionState.selectionStartX = mouseX;
        interactionState.selectionStartY = mouseY;
        interactionState.selectionEndX = mouseX;
        interactionState.selectionEndY = mouseY;
      }

      // Style for selected poles
      if (isSelected) {
        poleStrokeColor = isPrimaryInteraction
          ? color(...currentColors.textMain, 0.05)
          : color(...currentColors.textMain, 0.05);
        poleFillColor = isPrimaryInteraction
          ? color(...currentColors.link, 0.5)
          : color(...currentColors.link, 0.45);
      } else {
        // Style for non-selected poles
        setLineDash([3, 3]); // Reset dash style to solid for each this at the start.
        poleFillColor = color(...currentColors.textMain, 0.05); // A muted blue for non-selected poles
        poleStrokeColor = color(...currentColors.textMain, 0.15); // No stroke for non-selected enabled poles

        // Style for hovered poles
        if (isHovered) {
          setLineDash([3, 3]); // Reset dash style to solid for each this at the start.
          poleFillColor = color(...currentColors.link, 0.15); // A muted blue for non-selected poles
          poleStrokeColor = color(...currentColors.link, 0.15); // No stroke for non-selected enabled poles
        }
      }

      // Style for disabled poles
      if (!this.isEnabled) {
        setLineDash([6, 6]); // Apply dash for disabled this in rope mode
        poleStrokeColor = color(...currentColors.textMain, 0.25);
        poleFillColor = color(...currentColors.textMain, 0.2);
      }

      // Style for disabled and selected poles
      if (!this.isEnabled && isSelected) {
        setLineDash([6, 6]); // Apply dash for disabled this in rope mode
        poleStrokeColor = color(...currentColors.link, 0.25);
        poleFillColor = color(...currentColors.link, 0.2);
      }

      // Style for the closest pole to the mouse
      if (closestPole) {
        setLineDash([5, 5]); // Apply dash for disabled this in rope mode
        poleStrokeColor = color(...currentColors.link, 0.3);
        poleFillColor = color(...currentColors.link, 0.1);

        if (!interactionState.isDragging) {
          cursor(HAND);
        }
      }

      if (!foundClosestPole || this.length == 0) {
        if (!interactionState.isDragging) {
          cursor(ARROW);
        }
      }

      // this movement crosshair
      if (interactionState.crosshairToggle && isPrimaryInteraction) {
        fill(color(...currentColors.textMain, 0.15));
        drawCross(this.pos.x, this.pos.y, 0.5, 3000, 0);
      }
    } else {
      // --- Pole drawing logic for 'rope' mode ---

      if (mouseX > 0 || mouseX < width || mouseY > 0 || mouseY > height) {
        cursor("/rogo/pen_small.cur");
      }

      // Style for enabled poles
      if (this.isEnabled) {
        poleFillColor = color(...currentColors.textMain, 0.1);
        poleStrokeColor = null; // No stroke for enabled poles in rope mode
      } else {
        // Style for disabled poles
        poleFillColor = null; // noFill()
        poleStrokeColor = color(...currentColors.textMain, 0.25);
        currentPoleStrokeWeight = 1;
        setLineDash([6, 6]); // Apply dash for disabled this in rope mode
      }
    }

    // --- Apply the determined styles and draw the pole ---
    strokeWeight(currentPoleStrokeWeight);
    if (poleFillColor) {
      fill(poleFillColor);
    } else {
      noFill();
    }
    if (poleStrokeColor) {
      stroke(poleStrokeColor);
    } else {
      noStroke();
    }

    if (this.pos && typeof this.radius === "number" && this.radius > 0) {
      ellipse(this.pos.x, this.pos.y, this.radius * 2, this.radius * 2);
    }
    fill(...currentColors.textMain, 0.5);
    noStroke();
    if (interactionState.modes === "pole_adjust") {
      if (this.isEnabled) {
        fill(currentColors.textMain, 1);
        drawCross(this.pos.x, this.pos.y, this.radius / 3, 0.5);
      } else {
        drawCross(this.pos.x, this.pos.y, this.radius / 3, 0.5, 0, true);
      }
    } else if (this.isEnabled) {
      drawCross(this.pos.x, this.pos.y, this.radius / 3, 0.5, 0);
    } else if (!this.isEnabled) {
      drawCross(this.pos.x, this.pos.y, this.radius / 3, 0.5, 0, true);
    }
  }
}
