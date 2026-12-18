import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';

import {
  Camera,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';

import {
  useFaceDetectorOutput,
} from 'react-native-vision-camera-face-detector';

// ======================================================
// 1. ACTION THRESHOLDS
// ======================================================

const ACTION_THRESHOLDS = [
  { action: 'TURN_LEFT', axis: 'yaw', min: 25 },
  { action: 'TURN_RIGHT', axis: 'yaw', min: -25 },

  {
    action: 'BLINK',
    axis: 'eyes',
    open: 0.65,
    closed: 0.45,
    openFrames: 2,
    reopenFrames: 2,
    maxDuration: 6000,
  },

  { action: 'SMILE', axis: 'smile', min: 0.75 },

  {
  action: 'HEAD_NOD',
  axis: 'pitch',

  // Movement required in either direction
  movementDelta: 12,

  // Frames required to confirm each movement
  movementFrames: 2,

  // Normal head-position calibration
  baselineFrames: 8,

  // Maximum time to complete both movements
  maxDuration: 5000,
},

  { action: 'CONFIRMATION', frames: 3 },
];

// ======================================================
// 2. AVAILABLE RANDOM PROMPTS
// ======================================================

const ACTION_PROMPTS = [
  {
    id: 'TURN_LEFT',
    message: 'Turn your head LEFT',
    success: 'Left turn detected!',
  },
  {
    id: 'TURN_RIGHT',
    message: 'Turn your head RIGHT',
    success: 'Right turn detected!',
  },
  {
    id: 'BLINK',
    message: 'BLINK your eyes',
    success: 'Blink detected!',
  },
  {
    id: 'SMILE',
    message: 'Give me a SMILE',
    success: 'Smile detected!',
  },
  {
    id: 'HEAD_NOD',
    message: 'NOD your head',
    success: 'Head nod detected!',
  },
];

// ======================================================
// 3. HELPER FUNCTIONS
// ======================================================

const getThreshold = (action) => {
  return ACTION_THRESHOLDS.find(
    item => item.action === action
  );
};

const getRandomPrompt = (previousId) => {
  const availablePrompts = ACTION_PROMPTS.filter(
    item => item.id !== previousId
  );

  const randomIndex = Math.floor(
    Math.random() * availablePrompts.length
  );

  return availablePrompts[randomIndex];
};

// ======================================================
// 4. MAIN SCREEN
// ======================================================

export default function RandomActionChallengeScreen() {

  const device = useCameraDevice('front');

  const {
    hasPermission,
    requestPermission,
  } = useCameraPermission();

  // ====================================================
  // UI STATES
  // ====================================================

  const [paused, setPaused] = useState(false);

  const [permissionRequesting, setPermissionRequesting] =
    useState(false);

  const [permissionError, setPermissionError] = useState('');

  const [currentPrompt, setCurrentPrompt] = useState(
    () => getRandomPrompt(null)
  );

  const [feedback, setFeedback] = useState(
    'Perform the requested action'
  );

  const [faceVisible, setFaceVisible] = useState(false);

  const [completedCount, setCompletedCount] = useState(0);

  // ====================================================
  // GENERAL REFERENCES
  // ====================================================

  const currentPromptRef = useRef(currentPrompt);

  const previousPromptRef = useRef(null);

  const confirmationCount = useRef(0);

  const pausedRef = useRef(false);

  const nextPromptTimer = useRef(null);

  // ====================================================
  // BLINK DETECTION REFERENCES
  // ====================================================

  const blinkState = useRef('WAITING_FOR_OPEN');

  const blinkOpenCount = useRef(0);

  const blinkReopenCount = useRef(0);

  const leftEyeClosedSeen = useRef(false);

  const rightEyeClosedSeen = useRef(false);

  const blinkStartedAt = useRef(null);

  // ====================================================
  // HEAD NOD DETECTION REFERENCES
  // ====================================================

  const nodState = useRef('CALIBRATING');
  const nodFirstDirection = useRef(null);

  const nodBaselineSum = useRef(0);

  const nodBaselineCount = useRef(0);

  const nodBaseline = useRef(null);

  const nodDownCount = useRef(0);

  const nodReturnCount = useRef(0);

  const nodStartedAt = useRef(null);

  // ====================================================
  // RESET BLINK DETECTION
  // ====================================================

  const resetBlinkDetection = useCallback(() => {

    blinkState.current = 'WAITING_FOR_OPEN';

    blinkOpenCount.current = 0;

    blinkReopenCount.current = 0;

    leftEyeClosedSeen.current = false;

    rightEyeClosedSeen.current = false;

    blinkStartedAt.current = null;

  }, []);

  // ====================================================
  // RESET HEAD NOD DETECTION
  // ====================================================

 const resetNodDetection = useCallback(() => {

  nodState.current = 'CALIBRATING';

  nodBaselineSum.current = 0;

  nodBaselineCount.current = 0;

  nodBaseline.current = null;

  nodDownCount.current = 0;

  nodReturnCount.current = 0;

  nodFirstDirection.current = null;

  nodStartedAt.current = null;

}, []);

  // ====================================================
  // 5. PROMPT MANAGEMENT
  // ====================================================

  const selectNextPrompt = useCallback(() => {

    const nextPrompt = getRandomPrompt(
      previousPromptRef.current
    );

    previousPromptRef.current = nextPrompt.id;

    currentPromptRef.current = nextPrompt;

    confirmationCount.current = 0;

    resetBlinkDetection();

    resetNodDetection();

    setCurrentPrompt(nextPrompt);

    setFeedback('Perform the requested action');

    console.log('NEXT ACTION:', nextPrompt.id);

  }, [resetBlinkDetection, resetNodDetection]);

  // ====================================================
  // 6. COMPLETE CURRENT ACTION
  // ====================================================

  const completeCurrentAction = useCallback(() => {

    const completedPrompt = currentPromptRef.current;

    if (!completedPrompt) return;

    // Prevent duplicate completion
    currentPromptRef.current = null;

    confirmationCount.current = 0;

    resetBlinkDetection();

    resetNodDetection();

    setFeedback(completedPrompt.success);

    setCompletedCount(count => count + 1);

    console.log(
      'ACTION SUCCESS:',
      completedPrompt.id
    );

    nextPromptTimer.current = setTimeout(() => {

      if (!pausedRef.current) {
        selectNextPrompt();
      }

    }, 1400);

  }, [
    selectNextPrompt,
    resetBlinkDetection,
    resetNodDetection,
  ]);

  // ====================================================
  // 7. IMPROVED BLINK DETECTION
  // ====================================================

  const detectBlink = useCallback((face) => {

    const threshold = getThreshold('BLINK');

    const leftEye = face.leftEyeOpenProbability;

    const rightEye = face.rightEyeOpenProbability;

    if (
      typeof leftEye !== 'number' ||
      typeof rightEye !== 'number'
    ) {
      return false;
    }

    const bothEyesOpen =
      leftEye >= threshold.open &&
      rightEye >= threshold.open;

    const leftEyeClosed =
      leftEye <= threshold.closed;

    const rightEyeClosed =
      rightEye <= threshold.closed;

    // --------------------------------------------------
    // STATE 1: WAIT FOR BOTH EYES TO OPEN
    // --------------------------------------------------

    if (blinkState.current === 'WAITING_FOR_OPEN') {

      if (bothEyesOpen) {

        blinkOpenCount.current++;

        if (
          blinkOpenCount.current >= threshold.openFrames
        ) {

          blinkState.current = 'WAITING_FOR_CLOSE';

          blinkOpenCount.current = 0;

          console.log('BLINK: Eyes initially open');

        }

      } else {

        blinkOpenCount.current = 0;

      }

      return false;
    }

    // --------------------------------------------------
    // STATE 2: WAIT FOR EYES TO CLOSE
    // --------------------------------------------------

    if (blinkState.current === 'WAITING_FOR_CLOSE') {

      if (
        leftEyeClosed ||
        rightEyeClosed
      ) {

        blinkState.current = 'WAITING_FOR_REOPEN';

        blinkStartedAt.current = Date.now();

        leftEyeClosedSeen.current = leftEyeClosed;

        rightEyeClosedSeen.current = rightEyeClosed;

        blinkReopenCount.current = 0;

        console.log('BLINK: Closing detected');

      }

      return false;
    }

    // --------------------------------------------------
    // STATE 3: TRACK CLOSING AND REOPENING
    // --------------------------------------------------

    if (blinkState.current === 'WAITING_FOR_REOPEN') {

      if (leftEyeClosed) {
        leftEyeClosedSeen.current = true;
      }

      if (rightEyeClosed) {
        rightEyeClosedSeen.current = true;
      }

      // Timeout protection
      if (
        blinkStartedAt.current !== null &&
        Date.now() - blinkStartedAt.current >
          threshold.maxDuration
      ) {

        console.log('BLINK: Detection timed out');

        resetBlinkDetection();

        return false;
      }

      const completeEyeClosure =
        leftEyeClosedSeen.current &&
        rightEyeClosedSeen.current;

      if (
        completeEyeClosure &&
        bothEyesOpen
      ) {

        blinkReopenCount.current++;

        if (
          blinkReopenCount.current >=
          threshold.reopenFrames
        ) {

          console.log('BLINK SUCCESS');

          resetBlinkDetection();

          return true;
        }

      } else {

        blinkReopenCount.current = 0;

      }
    }

    return false;

  }, [resetBlinkDetection]);

  // ====================================================
  // 8. HEAD NOD DETECTION
  // ====================================================

 const detectHeadNod = useCallback((face) => {

  const threshold = getThreshold('HEAD_NOD');

  const pitch = face.pitchAngle;

  if (typeof pitch !== 'number') {
    return false;
  }

  // ================================================
  // STATE 1: CALIBRATE NORMAL HEAD POSITION
  // ================================================

  if (nodState.current === 'CALIBRATING') {

    nodBaselineSum.current += pitch;

    nodBaselineCount.current++;

    console.log(
      'NOD CALIBRATION:',
      nodBaselineCount.current,
      'PITCH:',
      pitch
    );

    if (
      nodBaselineCount.current >=
      threshold.baselineFrames
    ) {

      nodBaseline.current =
        nodBaselineSum.current /
        nodBaselineCount.current;

      nodState.current = 'WAITING_FOR_FIRST_MOVEMENT';

      console.log(
        'NOD BASELINE READY:',
        nodBaseline.current
      );

    }

    return false;
  }

  const pitchDifference =
    pitch - nodBaseline.current;

  // Based on your earlier pitch logs:
  // Negative pitch difference = HEAD DOWN
  // Positive pitch difference = HEAD UP

  const headDown =
    pitchDifference <= -threshold.movementDelta;

  const headUp =
    pitchDifference >= threshold.movementDelta;

  // ================================================
  // STATE 2: WAIT FOR EITHER FIRST MOVEMENT
  // ================================================

  if (
    nodState.current === 'WAITING_FOR_FIRST_MOVEMENT'
  ) {

    let direction = null;

    if (headDown) {
      direction = 'DOWN';
    } else if (headUp) {
      direction = 'UP';
    }

    if (direction !== null) {

      nodDownCount.current++;

      if (
        nodDownCount.current >=
        threshold.movementFrames
      ) {

        nodFirstDirection.current = direction;

        nodState.current = 'WAITING_FOR_OPPOSITE_MOVEMENT';

        nodStartedAt.current = Date.now();

        nodReturnCount.current = 0;

        console.log(
          'FIRST HEAD MOVEMENT DETECTED:',
          direction
        );

      }

    } else {

      nodDownCount.current = 0;

    }

    return false;
  }

  // ================================================
  // STATE 3: WAIT FOR THE OPPOSITE MOVEMENT
  // ================================================

  if (
    nodState.current === 'WAITING_FOR_OPPOSITE_MOVEMENT'
  ) {

    // Timeout protection
    if (
      nodStartedAt.current !== null &&
      Date.now() - nodStartedAt.current >
        threshold.maxDuration
    ) {

      console.log('HEAD NOD: Detection timed out');

      resetNodDetection();

      return false;
    }

    let oppositeMovementDetected = false;

    // First movement was DOWN.
    // Now wait for UP.

    if (nodFirstDirection.current === 'DOWN') {

      oppositeMovementDetected = headUp;

    }

    // First movement was UP.
    // Now wait for DOWN.

    else if (nodFirstDirection.current === 'UP') {

      oppositeMovementDetected = headDown;

    }

    if (oppositeMovementDetected) {

      nodReturnCount.current++;

      console.log(
        'OPPOSITE HEAD MOVEMENT:',
        nodFirstDirection.current === 'DOWN'
          ? 'UP'
          : 'DOWN',
        'CONFIRMATION:',
        nodReturnCount.current
      );

      if (
        nodReturnCount.current >=
        threshold.movementFrames
      ) {

        console.log(
          'HEAD NOD SUCCESS:',
          nodFirstDirection.current,
          '->',
          nodFirstDirection.current === 'DOWN'
            ? 'UP'
            : 'DOWN'
        );

        resetNodDetection();

        return true;
      }

    } else {

      nodReturnCount.current = 0;

    }
  }

  return false;

}, [resetNodDetection]);

  // ====================================================
  // 9. CHECK CURRENT ACTION
  // ====================================================

  const checkAction = useCallback((face) => {

    const prompt = currentPromptRef.current;

    if (!prompt) return;

    let actionDetected = false;

    const confirmationThreshold =
      getThreshold('CONFIRMATION').frames;

    // --------------------------------------------------
    // BLINK DETECTION
    // --------------------------------------------------

    if (prompt.id === 'BLINK') {

      actionDetected = detectBlink(face);

      if (actionDetected) {
        completeCurrentAction();
      }

      return;
    }

    // --------------------------------------------------
    // HEAD NOD DETECTION
    // --------------------------------------------------

    if (prompt.id === 'HEAD_NOD') {

      actionDetected = detectHeadNod(face);

      if (actionDetected) {
        completeCurrentAction();
      }

      return;
    }

    // --------------------------------------------------
    // OTHER ACTIONS
    // --------------------------------------------------

    switch (prompt.id) {

      case 'TURN_LEFT': {

        const threshold = getThreshold('TURN_LEFT');

        const yaw = face.yawAngle;

        actionDetected =
          typeof yaw === 'number' &&
          yaw >= threshold.min;

        break;
      }

      case 'TURN_RIGHT': {

        const threshold = getThreshold('TURN_RIGHT');

        const yaw = face.yawAngle;

        actionDetected =
          typeof yaw === 'number' &&
          yaw <= threshold.min;

        break;
      }

      case 'SMILE': {

        const threshold = getThreshold('SMILE');

        const smile = face.smilingProbability;

        actionDetected =
          typeof smile === 'number' &&
          smile >= threshold.min;

        break;
      }

      default:
        actionDetected = false;
    }

    // --------------------------------------------------
    // CONFIRM OTHER ACTIONS ACROSS MULTIPLE FRAMES
    // --------------------------------------------------

    if (actionDetected) {

      confirmationCount.current++;

    } else {

      confirmationCount.current = 0;

    }

    if (
      confirmationCount.current >= confirmationThreshold
    ) {

      completeCurrentAction();

    }

  }, [
    completeCurrentAction,
    detectBlink,
    detectHeadNod,
  ]);

  // ====================================================
  // 10. FACE DETECTION CALLBACK
  // ====================================================

  const handleFacesDetected = useCallback(
    (detectedFaces) => {

      if (pausedRef.current) return;

      if (
        !detectedFaces ||
        detectedFaces.length === 0
      ) {

        setFaceVisible(false);

        confirmationCount.current = 0;

        resetBlinkDetection();

        resetNodDetection();

        return;
      }

      setFaceVisible(true);

      const face = detectedFaces[0];

      checkAction(face);

      // Log eye probabilities only during blink action
      if (currentPromptRef.current?.id === 'BLINK') {

        console.log(
          'LEFT EYE:',
          face.leftEyeOpenProbability
        );

        console.log(
          'RIGHT EYE:',
          face.rightEyeOpenProbability
        );

      }

      // Log pitch angle only during head nod action
      if (currentPromptRef.current?.id === 'HEAD_NOD') {

        console.log(
          'HEAD PITCH:',
          face.pitchAngle
        );

        if (nodBaseline.current !== null) {

          console.log(
            'PITCH DIFFERENCE:',
            face.pitchAngle - nodBaseline.current
          );

        }

      }

    },
    [
      checkAction,
      resetBlinkDetection,
      resetNodDetection,
    ]
  );

  // ====================================================
  // 11. FACE DETECTOR CONFIGURATION
  // ====================================================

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

      console.error(
        'FACE DETECTION ERROR:',
        error
      );

    },

  });

  // ====================================================
  // 12. CAMERA PERMISSION
  // ====================================================

  const handleRequestPermission = useCallback(
    async () => {

      if (permissionRequesting) return;

      setPermissionRequesting(true);

      setPermissionError('');

      try {

        await requestPermission();

      } catch (error) {

        console.error(
          'CAMERA PERMISSION ERROR:',
          error
        );

        setPermissionError(
          error?.message ||
          'Unable to request camera permission.'
        );

      } finally {

        setPermissionRequesting(false);

      }

    },
    [permissionRequesting, requestPermission]
  );

  // ====================================================
  // 13. PAUSE / RESUME
  // ====================================================

  const toggleCamera = useCallback(() => {

    const nextPausedState = !pausedRef.current;

    pausedRef.current = nextPausedState;

    setPaused(nextPausedState);

    confirmationCount.current = 0;

    resetBlinkDetection();

    resetNodDetection();

    if (nextPromptTimer.current) {

      clearTimeout(nextPromptTimer.current);

      nextPromptTimer.current = null;

    }

    if (nextPausedState) {

      setFeedback('Challenge paused');

      console.log('CHALLENGE PAUSED');

    } else {

      if (!currentPromptRef.current) {
        selectNextPrompt();
      }

      setFeedback('Continue the requested action');

      console.log('CHALLENGE RESUMED');

    }

  }, [
    resetBlinkDetection,
    resetNodDetection,
    selectNextPrompt,
  ]);

  // ====================================================
  // 14. CLEANUP
  // ====================================================

  useEffect(() => {

    return () => {

      if (nextPromptTimer.current) {
        clearTimeout(nextPromptTimer.current);
      }

    };

  }, []);

  // ====================================================
  // 15. PERMISSION SCREEN
  // ====================================================

  if (!hasPermission) {

    return (
      <View style={styles.center}>

        <Text style={styles.permissionTitle}>
          Camera Permission Required
        </Text>

        <Pressable
          style={styles.button}
          onPress={handleRequestPermission}
          disabled={permissionRequesting}
        >

          <Text style={styles.buttonText}>
            {permissionRequesting
              ? 'Requesting...'
              : 'Grant Permission'}
          </Text>

        </Pressable>

        {!!permissionError && (
          <Text style={styles.errorText}>
            {permissionError}
          </Text>
        )}

      </View>
    );
  }

  // ====================================================
  // 16. CAMERA CHECK
  // ====================================================

  if (!device) {

    return (
      <View style={styles.center}>

        <Text style={styles.permissionTitle}>
          No Front Camera Found
        </Text>

      </View>
    );
  }

  // ====================================================
  // 17. MAIN UI
  // ====================================================

  return (

    <View style={styles.container}>

      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={!paused}
        outputs={[faceDetectorOutput]}
      />

      {/* TOP PROMPT */}

      <View style={styles.topContainer}>

        <Text style={styles.heading}>
          FACE ACTION CHALLENGE
        </Text>

        <View style={styles.promptCard}>

          <Text style={styles.promptLabel}>
            YOUR NEXT ACTION
          </Text>

          <Text style={styles.promptText}>
            {currentPrompt?.message || 'Get ready...'}
          </Text>

        </View>

      </View>

      {/* FACE STATUS */}

      {!paused && (

        <View style={styles.faceStatusContainer}>

          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: faceVisible
                  ? '#22C55E'
                  : '#F59E0B',
              },
            ]}
          />

          <Text style={styles.faceStatusText}>
            {faceVisible
              ? 'Face detected'
              : 'Position your face in the camera'}
          </Text>

        </View>

      )}

      {/* FEEDBACK */}

      <View style={styles.bottomContainer}>

        <Text style={styles.feedbackText}>
          {paused ? 'Challenge paused' : feedback}
        </Text>

        <Text style={styles.counterText}>
          Actions completed: {completedCount}
        </Text>

        <Pressable
          style={[
            styles.button,
            paused && styles.resumeButton,
          ]}
          onPress={toggleCamera}
        >

          <Text style={styles.buttonText}>
            {paused ? 'RESUME' : 'PAUSE'}
          </Text>

        </Pressable>

      </View>

      {/* PAUSED OVERLAY */}

      {paused && (

        <View style={styles.pausedOverlay}>

          <Text style={styles.pausedText}>
            PAUSED
          </Text>

          <Text style={styles.pausedSubText}>
            Press Resume to continue
          </Text>

        </View>

      )}

    </View>
  );
}

// ======================================================
// 18. STYLES
// ======================================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#000000',
  },

  center: {
    flex: 1,
    backgroundColor: '#101827',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },

  permissionTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 24,
    textAlign: 'center',
  },

  errorText: {
    color: '#F87171',
    marginTop: 16,
    textAlign: 'center',
  },

  topContainer: {
    position: 'absolute',
    top: 55,
    left: 20,
    right: 20,
    alignItems: 'center',
  },

  heading: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 20,
    textShadowColor: '#000000',
    textShadowRadius: 8,
  },

  promptCard: {
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderRadius: 18,
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#64748B',
  },

  promptLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 12,
  },

  promptText: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    textAlign: 'center',
  },

  faceStatusContainer: {
    position: 'absolute',
    top: 245,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 25,
  },

  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginRight: 9,
  },

  faceStatusText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },

  bottomContainer: {
    position: 'absolute',
    bottom: 35,
    left: 20,
    right: 20,
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.90)',
    padding: 20,
    borderRadius: 18,
  },

  feedbackText: {
    color: '#4ADE80',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },

  counterText: {
    color: '#CBD5E1',
    fontSize: 13,
    marginBottom: 18,
  },

  button: {
    backgroundColor: '#DC2626',
    paddingVertical: 14,
    paddingHorizontal: 45,
    borderRadius: 30,
    minWidth: 160,
    alignItems: 'center',
  },

  resumeButton: {
    backgroundColor: '#16A34A',
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },

  pausedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  pausedText: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: 4,
  },

  pausedSubText: {
    color: '#CBD5E1',
    fontSize: 15,
    marginTop: 12,
  },

});