
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';

import {
  Camera,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';

import {
  useFaceDetectorOutput,
} from 'react-native-vision-camera-face-detector';

// =====================================================
// 1. CONFIGURATION
// =====================================================

// These are starting direction assumptions.
// If LEFT and RIGHT are reversed on your phone,
// change the direction values for those two actions.

const HEAD_ANGLE_THRESHOLDS = {
  left: {
    axis: 'yaw',
    direction: 'positive',
    minAngle: 20,
  },

  right: {
    axis: 'yaw',
    direction: 'negative',
    minAngle: 20,
  },

  nodDown: {
    axis: 'pitch',
    direction: 'positive',
    minAngle: 18,
  },

  nodUp: {
    axis: 'pitch',
    direction: 'negative',
    minAngle: 18,
  },
};

// Neutral tolerance relative to the calibrated baseline.
// All three axes must return within these ranges.

const NEUTRAL_TOLERANCE = {
  yaw: 10,
  pitch: 10,
  roll: 10,
};

// Timing configuration (milliseconds)

const CALIBRATION_DURATION = 1500;

const MOVEMENT_HOLD_DURATION = 500;

const RETURN_HOLD_DURATION = 500;

// =====================================================
// 2. INSTRUCTION SEQUENCE
// =====================================================

const INSTRUCTION_SEQUENCE = [
  {
    id: 'left',
    title: 'TURN YOUR HEAD LEFT',
    description: 'Slowly turn your face towards your left.',
    config: HEAD_ANGLE_THRESHOLDS.left,
  },
  {
    id: 'right',
    title: 'TURN YOUR HEAD RIGHT',
    description: 'Slowly turn your face towards your right.',
    config: HEAD_ANGLE_THRESHOLDS.right,
  },
  {
    id: 'nodDown',
    title: 'NOD YOUR HEAD DOWN',
    description: 'Slowly look down.',
    config: HEAD_ANGLE_THRESHOLDS.nodDown,
  },
  {
    id: 'nodUp',
    title: 'NOD YOUR HEAD UP',
    description: 'Slowly look up.',
    config: HEAD_ANGLE_THRESHOLDS.nodUp,
  },
];

// =====================================================
// 3. INITIAL SEQUENCE STATE
// =====================================================

const createInitialMachine = () => ({
  phase: 'WAITING',

  actionIndex: 0,

  baseline: null,

  calibrationStart: null,

  calibrationSamples: [],

  holdStart: null,

  neutralStart: null,

  completed: [],
});

const createInitialSequenceView = () => ({
  phase: 'WAITING',

  instruction: 'Position your face in front of the camera',

  description: 'Look straight at the camera to begin.',

  completed: 0,

  total: INSTRUCTION_SEQUENCE.length,

  result: null,
});

// =====================================================
// 4. ANGLE UTILITIES
// =====================================================

const getFaceAngles = (face) => ({
  yaw: Number(face.yawAngle ?? 0),
  pitch: Number(face.pitchAngle ?? 0),
  roll: Number(face.rollAngle ?? 0),
});

const calculateAverageAngles = (samples) => {

  const total = samples.length;

  return {
    yaw: samples.reduce(
      (sum, item) => sum + item.yaw,
      0
    ) / total,

    pitch: samples.reduce(
      (sum, item) => sum + item.pitch,
      0
    ) / total,

    roll: samples.reduce(
      (sum, item) => sum + item.roll,
      0
    ) / total,
  };
};

const calculateAngleDifference = (angles, baseline) => ({
  yaw: angles.yaw - baseline.yaw,
  pitch: angles.pitch - baseline.pitch,
  roll: angles.roll - baseline.roll,
});

const isNeutralPosition = (difference) => {

  return (
    Math.abs(difference.yaw) <= NEUTRAL_TOLERANCE.yaw &&
    Math.abs(difference.pitch) <= NEUTRAL_TOLERANCE.pitch &&
    Math.abs(difference.roll) <= NEUTRAL_TOLERANCE.roll
  );
};

const matchesInstruction = (difference, config) => {

  const angle = difference[config.axis];

  if (!Number.isFinite(angle)) {
    return false;
  }

  if (config.direction === 'positive') {
    return angle >= config.minAngle;
  }

  return angle <= -config.minAngle;
};

// =====================================================
// 5. COMPONENT
// =====================================================

export default function NativeFaceDetectorScreen() {

  // Camera
  const device = useCameraDevice('front');

  const {
    hasPermission,
    requestPermission,
  } = useCameraPermission();

  // UI state
  const [paused, setPaused] = useState(false);

  const [faces, setFaces] = useState([]);

  const [movement, setMovement] = useState('WAITING');

  const [cameraSize, setCameraSize] = useState({
    width: 0,
    height: 0,
  });

  // Instruction verification UI
  const [sequenceView, setSequenceView] = useState(
    createInitialSequenceView()
  );

  // Sequence engine reference
  const sequenceMachine = useRef(
    createInitialMachine()
  );

  // Face tracking references
  const previousPositions = useRef({});

  const lastLogTime = useRef(0);

  const previousFaceCount = useRef(0);

  // Request camera permission
  useEffect(() => {

    if (!hasPermission) {
      requestPermission();
    }

  }, [hasPermission, requestPermission]);

  // =====================================================
  // 6. RESET FACE TRACKING
  // =====================================================

  const resetTracking = () => {

    previousPositions.current = {};

    previousFaceCount.current = 0;

    lastLogTime.current = 0;

    setFaces([]);

    setMovement('WAITING');
  };

  // =====================================================
  // 7. RESTART INSTRUCTION SEQUENCE
  // =====================================================

  const restartSequence = () => {

    sequenceMachine.current = createInitialMachine();

    setSequenceView(createInitialSequenceView());

    console.log('INSTRUCTION SEQUENCE RESTARTED');
  };

  // =====================================================
  // 8. PAUSE / RESUME
  // =====================================================

  const toggleCamera = () => {

    resetTracking();

    if (!paused) {

      console.log('FACE DETECTION PAUSED');

    } else {

      console.log('FACE DETECTION RESUMED');
    }

    // Preserve instruction progress when paused.
    setPaused(current => !current);
  };

  // =====================================================
  // 9. FACE POSITION MOVEMENT
  // =====================================================

  const calculateMovement = (
    face,
    previousPosition
  ) => {

    if (!previousPosition) {

      return {
        movement: 'INITIALIZING',
        deltaX: 0,
        deltaY: 0,
      };
    }

    const centerX =
      face.bounds.x + face.bounds.width / 2;

    const centerY =
      face.bounds.y + face.bounds.height / 2;

    const deltaX = centerX - previousPosition.x;

    const deltaY = centerY - previousPosition.y;

    const thresholdX = 12;

    const thresholdY = 12;

    const horizontal =
      Math.abs(deltaX) > thresholdX;

    const vertical =
      Math.abs(deltaY) > thresholdY;

    let direction = 'STATIONARY';

    if (horizontal && vertical) {

      direction =
        `${deltaX > 0 ? 'RIGHT' : 'LEFT'} + ${
          deltaY > 0 ? 'DOWN' : 'UP'
        }`;

    } else if (horizontal) {

      direction = deltaX > 0 ? 'RIGHT' : 'LEFT';

    } else if (vertical) {

      direction = deltaY > 0 ? 'DOWN' : 'UP';
    }

    return {
      movement: direction,
      deltaX: Math.round(deltaX),
      deltaY: Math.round(deltaY),
    };
  };

  // =====================================================
  // 10. AUTOMATIC INSTRUCTION VERIFICATION ENGINE
  // =====================================================

  const processInstructionSequence = (face, now) => {

    const machine = sequenceMachine.current;

    const angles = getFaceAngles(face);

    // -------------------------------------------------
    // PHASE 1: INITIAL WAITING
    // -------------------------------------------------

    if (machine.phase === 'WAITING') {

      machine.phase = 'CALIBRATING';

      machine.calibrationStart = now;

      machine.calibrationSamples = [];

      setSequenceView({
        phase: 'CALIBRATING',

        instruction: 'LOOK STRAIGHT AT THE CAMERA',

        description: 'Keep your head straight and hold still.',

        completed: 0,

        total: INSTRUCTION_SEQUENCE.length,

        result: null,
      });

      console.log('CALIBRATION STARTED');

      return;
    }

    // -------------------------------------------------
    // PHASE 2: CALIBRATION
    // -------------------------------------------------

    if (machine.phase === 'CALIBRATING') {

      machine.calibrationSamples.push(angles);

      const elapsed =
        now - machine.calibrationStart;

      if (elapsed >= CALIBRATION_DURATION) {

        if (machine.calibrationSamples.length < 5) {
          return;
        }

        // Establish the neutral head position.
        machine.baseline = calculateAverageAngles(
          machine.calibrationSamples
        );

        machine.phase = 'ACTION';

        machine.holdStart = null;

        const firstInstruction =
          INSTRUCTION_SEQUENCE[0];

        setSequenceView({
          phase: 'ACTION',

          instruction: firstInstruction.title,

          description: firstInstruction.description,

          completed: 0,

          total: INSTRUCTION_SEQUENCE.length,

          result: null,
        });

        console.log('CALIBRATION COMPLETED');

        console.log('NEUTRAL BASELINE:', machine.baseline);
      }

      return;
    }

    // -------------------------------------------------
    // PHASE 3: ALL INSTRUCTIONS COMPLETED
    // -------------------------------------------------

    if (machine.phase === 'COMPLETED') {
      return;
    }

    // Calculate angle differences relative to baseline.
    const difference = calculateAngleDifference(
      angles,
      machine.baseline
    );

    // -------------------------------------------------
    // PHASE 4: PERFORM REQUESTED MOVEMENT
    // -------------------------------------------------

    if (machine.phase === 'ACTION') {

      const instruction =
        INSTRUCTION_SEQUENCE[machine.actionIndex];

      if (!instruction) {
        return;
      }

      const matched = matchesInstruction(
        difference,
        instruction.config
      );

      if (matched) {

        if (machine.holdStart === null) {

          machine.holdStart = now;

        }

        const holdDuration =
          now - machine.holdStart;

        if (holdDuration >= MOVEMENT_HOLD_DURATION) {

          console.log(
            'INSTRUCTION VERIFIED:',
            instruction.id
          );

          console.log(
            'ANGLE DIFFERENCE:',
            difference
          );

          machine.completed.push(instruction.id);

          machine.phase = 'RETURN';

          machine.holdStart = null;

          machine.neutralStart = null;

          setSequenceView({
            phase: 'RETURN',

            instruction: 'RETURN YOUR HEAD TO CENTER',

            description: 'Bring your head back to its original position.',

            completed: machine.completed.length,

            total: INSTRUCTION_SEQUENCE.length,

            result: null,
          });
        }

      } else {

        // Reset hold timer if the angle falls below
        // the required threshold before confirmation.

        machine.holdStart = null;
      }

      return;
    }

    // -------------------------------------------------
    // PHASE 5: RETURN TO NEUTRAL POSITION
    // -------------------------------------------------

    if (machine.phase === 'RETURN') {

      const neutral = isNeutralPosition(difference);

      if (neutral) {

        if (machine.neutralStart === null) {

          machine.neutralStart = now;
        }

        const neutralDuration =
          now - machine.neutralStart;

        if (neutralDuration >= RETURN_HOLD_DURATION) {

          console.log('RETURN TO CENTER VERIFIED');

          machine.actionIndex++;

          machine.neutralStart = null;

          machine.holdStart = null;

          // Check if all instructions are completed.
          if (
            machine.actionIndex >=
            INSTRUCTION_SEQUENCE.length
          ) {

            machine.phase = 'COMPLETED';

            setSequenceView({
              phase: 'COMPLETED',

              instruction: 'VERIFICATION COMPLETED',

              description: 'All requested head movements were successfully verified.',

              completed: machine.completed.length,

              total: INSTRUCTION_SEQUENCE.length,

              result: 'SUCCESS',
            });

            console.log('ALL INSTRUCTIONS COMPLETED');

            return;
          }

          // Show next instruction.
          const nextInstruction =
            INSTRUCTION_SEQUENCE[machine.actionIndex];

          machine.phase = 'ACTION';

          setSequenceView({
            phase: 'ACTION',

            instruction: nextInstruction.title,

            description: nextInstruction.description,

            completed: machine.completed.length,

            total: INSTRUCTION_SEQUENCE.length,

            result: null,
          });

          console.log(
            'NEXT INSTRUCTION:',
            nextInstruction.id
          );
        }

      } else {

        // Must remain neutral for the full duration.
        machine.neutralStart = null;
      }
    }
  };

  // =====================================================
  // 11. HEAD ORIENTATION DIAGNOSTICS
  // =====================================================

  const getHeadDirection = (face) => {

    const angles = getFaceAngles(face);

    const result = [];

    if (
      angles.yaw >= HEAD_ANGLE_THRESHOLDS.left.minAngle
    ) {
      result.push('LEFT');
    } else if (
      angles.yaw <= -HEAD_ANGLE_THRESHOLDS.right.minAngle
    ) {
      result.push('RIGHT');
    }

    if (
      angles.pitch >= HEAD_ANGLE_THRESHOLDS.nodDown.minAngle
    ) {
      result.push('NOD DOWN');
    } else if (
      angles.pitch <= -HEAD_ANGLE_THRESHOLDS.nodUp.minAngle
    ) {
      result.push('NOD UP');
    }

    return result.length > 0
      ? result.join(' | ')
      : 'HEAD STRAIGHT';
  };

  // =====================================================
  // 12. MAIN FACE DETECTION CALLBACK
  // =====================================================

  const handleFacesDetected = useCallback((detectedFaces) => {

    if (paused) return;

    const now = Date.now();

    // Update camera overlay on every callback.
    setFaces(detectedFaces);

    if (detectedFaces.length === 0) {

      if (previousFaceCount.current !== 0) {
        console.log('NO FACE DETECTED');
      }

      previousFaceCount.current = 0;

      previousPositions.current = {};

      setMovement('NO FACE');

      return;
    }

    previousFaceCount.current = detectedFaces.length;

    // Use the largest detected face as the person
    // performing the verification.
    const primaryFace = [...detectedFaces].sort(
      (a, b) =>
        (b.bounds.width * b.bounds.height) -
        (a.bounds.width * a.bounds.height)
    )[0];

    // Process instructions on every detector callback,
    // not just the throttled console logging interval.
    processInstructionSequence(primaryFace, now);

    // -------------------------------------------------
    // CONSOLE LOGGING
    // -------------------------------------------------

    if (now - lastLogTime.current < 700) {
      return;
    }

    lastLogTime.current = now;

    const nextPositions = {};

    const faceSummaries = detectedFaces.map(
      (face, index) => {

        const trackingId =
          face.trackingId ?? `face-${index}`;

        const bounds = face.bounds;

        const centerX =
          bounds.x + bounds.width / 2;

        const centerY =
          bounds.y + bounds.height / 2;

        const previous =
          previousPositions.current[trackingId];

        const movementResult = calculateMovement(
          face,
          previous
        );

        nextPositions[trackingId] = {
          x: centerX,
          y: centerY,
        };

        const headDirection =
          getHeadDirection(face);

        const summary = {

          trackingId,

          position: {
            x: Math.round(bounds.x),
            y: Math.round(bounds.y),
            width: Math.round(bounds.width),
            height: Math.round(bounds.height),
          },

          center: {
            x: Math.round(centerX),
            y: Math.round(centerY),
          },

          movement: movementResult.movement,

          positionChange: {
            deltaX: movementResult.deltaX,
            deltaY: movementResult.deltaY,
          },

          headRotation: {
            yaw: face.yawAngle,
            pitch: face.pitchAngle,
            roll: face.rollAngle,
          },

          headDirection,

          expressions: {
            smiling: face.smilingProbability,
            leftEyeOpen: face.leftEyeOpenProbability,
            rightEyeOpen: face.rightEyeOpenProbability,
          },

          landmarks: face.landmarks ?? null,
        };

        console.log(`FACE ${index + 1}`);

        console.log('TRACKING ID:', trackingId);

        console.log('FACE POSITION:', summary.position);

        console.log('FACE CENTER:', summary.center);

        console.log('FACE MOVEMENT:', summary.movement);

        console.log('POSITION CHANGE:', summary.positionChange);

        console.log('HEAD ROTATION:', summary.headRotation);

        console.log('HEAD DIRECTION:', headDirection);

        console.log('EXPRESSIONS:', summary.expressions);

        console.log('LANDMARKS:', summary.landmarks);

        return summary;
      }
    );

    previousPositions.current = nextPositions;

    setMovement(
      faceSummaries
        .map((face, index) =>
          `Face ${index + 1}: ${face.movement}`
        )
        .join(' | ')
    );

    console.log('TOTAL FACES:', detectedFaces.length);

    console.log('----------------------------');

  }, [paused]);

  // =====================================================
  // 13. CONFIGURE FACE DETECTOR
  // =====================================================

  const faceDetectorOutput = useFaceDetectorOutput({

    performanceMode: 'fast',

    trackingEnabled: true,

    runLandmarks: true,

    runClassifications: true,

    runContours: false,

    minFaceSize: 0.10,

    cameraFacing: 'front',

    onFacesDetected: handleFacesDetected,

    onError: (error) => {
      console.error('FACE DETECTION ERROR:', error);
    },
  });

  // =====================================================
  // 14. CAMERA PERMISSION
  // =====================================================

  if (!hasPermission) {

    return (
      <View style={styles.center}>

        <Text style={styles.message}>
          Camera permission required
        </Text>

        <Pressable
          style={styles.button}
          onPress={requestPermission}
        >
          <Text style={styles.buttonText}>
            Grant Permission
          </Text>
        </Pressable>

      </View>
    );
  }

  if (!device) {

    return (
      <View style={styles.center}>

        <Text style={styles.message}>
          No front camera found
        </Text>

      </View>
    );
  }

  // =====================================================
  // 15. MAIN UI
  // =====================================================

  return (

    <View style={styles.container}>

      {/* CAMERA PREVIEW */}

      <View
        style={styles.cameraContainer}
        onLayout={(event) => {

          const { width, height } =
            event.nativeEvent.layout;

          setCameraSize({ width, height });
        }}
      >

        <Camera
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={!paused}
          outputs={[faceDetectorOutput]}
        />

        {/* FACE BOUNDING BOXES */}

        {!paused && faces.map((face, index) => {

          const bounds = face.bounds;

          const frameWidth = face.frameWidth;

          const frameHeight = face.frameHeight;

          if (
            !frameWidth ||
            !frameHeight ||
            !cameraSize.width ||
            !cameraSize.height
          ) {
            return null;
          }

          const scale = Math.max(
            cameraSize.width / frameWidth,
            cameraSize.height / frameHeight
          );

          const offsetX =
            (cameraSize.width - frameWidth * scale) / 2;

          const offsetY =
            (cameraSize.height - frameHeight * scale) / 2;

          const left =
            (frameWidth - bounds.x - bounds.width) *
            scale + offsetX;

          const top =
            bounds.y * scale + offsetY;

          const boxWidth = bounds.width * scale;

          const boxHeight = bounds.height * scale;

          const centerX = left + boxWidth / 2;

          const centerY = top + boxHeight / 2;

          return (

            <React.Fragment
              key={face.trackingId ?? `face-${index}`}
            >

              <View
                style={[
                  styles.faceBox,
                  {
                    left,
                    top,
                    width: boxWidth,
                    height: boxHeight,
                  },
                ]}
              />

              <View
                style={[
                  styles.centerPoint,
                  {
                    left: centerX - 5,
                    top: centerY - 5,
                  },
                ]}
              />

              <View
                style={[
                  styles.faceLabel,
                  {
                    left,
                    top: Math.max(4, top - 30),
                  },
                ]}
              >

                <Text style={styles.labelText}>
                  FACE #{face.trackingId ?? index + 1}
                </Text>

              </View>

            </React.Fragment>
          );
        })}

        {/* TOP STATUS */}

        <View style={styles.topPanel}>

          <Text style={styles.heading}>
            FACE VERIFICATION
          </Text>

          <Text style={styles.status}>
            {paused
              ? 'DETECTION PAUSED'
              : '● DETECTION ACTIVE'}
          </Text>

          <Text style={styles.info}>
            Faces detected: {paused ? '--' : faces.length}
          </Text>

        </View>

        {/* PAUSED OVERLAY */}

        {paused && (

          <View style={styles.pausedOverlay}>

            <Text style={styles.pausedText}>
              CAMERA PAUSED
            </Text>

            <Text style={styles.pausedSubtext}>
              Press Resume to continue
            </Text>

          </View>
        )}

      </View>

      {/* BOTTOM INFORMATION PANEL */}

      <ScrollView
        style={styles.bottomPanel}
        contentContainerStyle={styles.bottomContent}
      >

        {/* INSTRUCTION VERIFICATION */}

        <View style={styles.instructionCard}>

          <Text style={styles.panelTitle}>
            FOLLOW THE INSTRUCTIONS
          </Text>

          <Text style={styles.instructionStatus}>
            {paused
              ? 'PAUSED'
              : sequenceView.phase}
          </Text>

          <Text style={styles.instructionTitle}>
            {paused
              ? 'Detection paused'
              : sequenceView.instruction}
          </Text>

          <Text style={styles.instructionDescription}>
            {sequenceView.description}
          </Text>

          {/* PROGRESS */}

          <View style={styles.progressRow}>

            <Text style={styles.progressText}>
              Completed: {sequenceView.completed}/
              {sequenceView.total}
            </Text>

            {sequenceView.phase === 'COMPLETED' && (
              <Text style={styles.successText}>
                SUCCESS
              </Text>
            )}

          </View>

          <View style={styles.progressBackground}>

            <View
              style={[
                styles.progressFill,
                {
                  width: `${
                    (sequenceView.completed /
                      sequenceView.total) * 100
                  }%`,
                },
              ]}
            />

          </View>

          {sequenceView.phase === 'COMPLETED' && (

            <Text style={styles.successMessage}>
              All head movement instructions verified!
            </Text>

          )}

        </View>

        {/* FACE POSITION INFORMATION */}

        <View style={styles.faceMovementCard}>

          <Text style={styles.panelTitle}>
            FACE POSITION MOVEMENT
          </Text>

          <Text style={styles.movementText}>
            {paused ? 'PAUSED' : movement}
          </Text>

        </View>

        {/* FACE ANGLE INFORMATION */}

        {faces.length > 0 && !paused && (

          faces.map((face, index) => (

            <View
              key={face.trackingId ?? index}
              style={styles.faceInfo}
            >

              <Text style={styles.faceInfoTitle}>
                Face {index + 1} | ID: {face.trackingId ?? 'N/A'}
              </Text>

              <Text style={styles.detail}>
                Yaw: {Number(face.yawAngle ?? 0).toFixed(1)}°
                {'   '}
                Pitch: {Number(face.pitchAngle ?? 0).toFixed(1)}°
                {'   '}
                Roll: {Number(face.rollAngle ?? 0).toFixed(1)}°
              </Text>

              <Text style={styles.detail}>
                Current orientation: {getHeadDirection(face)}
              </Text>

              <Text style={styles.detail}>
                Smile: {Math.round(
                  (face.smilingProbability ?? 0) * 100
                )}%
                {'   '}
                Left eye: {Math.round(
                  (face.leftEyeOpenProbability ?? 0) * 100
                )}%
                {'   '}
                Right eye: {Math.round(
                  (face.rightEyeOpenProbability ?? 0) * 100
                )}%
              </Text>

            </View>
          ))
        )}

        {/* RESTART SEQUENCE */}

        <Pressable
          style={styles.restartButton}
          onPress={restartSequence}
        >

          <Text style={styles.buttonText}>
            RESTART VERIFICATION
          </Text>

        </Pressable>

        {/* PAUSE / RESUME */}

        <Pressable
          style={[
            styles.button,
            paused ? styles.resumeButton : styles.pauseButton,
          ]}
          onPress={toggleCamera}
        >

          <Text style={styles.buttonText}>
            {paused
              ? '▶  RESUME DETECTION'
              : 'Ⅱ  PAUSE DETECTION'}
          </Text>

        </Pressable>

      </ScrollView>

    </View>
  );
}

// =====================================================
// 16. STYLES
// =====================================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#101713',
  },

  cameraContainer: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#000',
  },

  center: {
    flex: 1,
    backgroundColor: '#101713',
    alignItems: 'center',
    justifyContent: 'center',
  },

  message: {
    color: '#fff',
    fontSize: 17,
  },

  topPanel: {
    position: 'absolute',
    top: 45,
    left: 15,
    right: 15,
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },

  heading: {
    color: '#00FF88',
    fontSize: 17,
    fontWeight: 'bold',
  },

  status: {
    color: '#fff',
    marginTop: 8,
    fontWeight: 'bold',
  },

  info: {
    color: '#ddd',
    marginTop: 5,
  },

  faceBox: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#00FF66',
    borderRadius: 8,
  },

  centerPoint: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF3333',
    borderWidth: 1,
    borderColor: '#fff',
  },

  faceLabel: {
    position: 'absolute',
    backgroundColor: '#00AA55',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 5,
  },

  labelText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },

  pausedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  pausedText: {
    color: '#FFCC66',
    fontSize: 25,
    fontWeight: 'bold',
  },

  pausedSubtext: {
    color: '#fff',
    marginTop: 10,
  },

  bottomPanel: {
    flex: 1,
    backgroundColor: '#17231B',
  },

  bottomContent: {
    padding: 14,
    paddingBottom: 25,
  },

  instructionCard: {
    backgroundColor: '#24352A',
    padding: 15,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#355440',
  },

  panelTitle: {
    color: '#00FF88',
    fontWeight: 'bold',
    fontSize: 14,
  },

  instructionStatus: {
    color: '#FFCC66',
    fontSize: 11,
    fontWeight: 'bold',
    marginTop: 10,
  },

  instructionTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 8,
  },

  instructionDescription: {
    color: '#ccc',
    fontSize: 13,
    marginTop: 8,
  },

  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },

  progressText: {
    color: '#ddd',
    fontSize: 12,
  },

  successText: {
    color: '#00FF88',
    fontWeight: 'bold',
  },

  progressBackground: {
    height: 8,
    backgroundColor: '#111',
    borderRadius: 5,
    overflow: 'hidden',
    marginTop: 8,
  },

  progressFill: {
    height: 8,
    backgroundColor: '#00DD77',
    borderRadius: 5,
  },

  successMessage: {
    color: '#00FF88',
    marginTop: 12,
    fontWeight: 'bold',
  },

  faceMovementCard: {
    backgroundColor: '#24352A',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
  },

  movementText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
    marginTop: 8,
  },

  faceInfo: {
    backgroundColor: '#24352A',
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
  },

  faceInfoTitle: {
    color: '#00FF88',
    fontWeight: 'bold',
  },

  detail: {
    color: '#ddd',
    fontSize: 11,
    marginTop: 6,
  },

  button: {
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },

  restartButton: {
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: '#2563EB',
  },

  pauseButton: {
    backgroundColor: '#D97706',
  },

  resumeButton: {
    backgroundColor: '#16A34A',
  },

  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },

});
