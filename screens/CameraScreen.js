import React, { useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  ScrollView,
  useWindowDimensions,
} from 'react-native';

import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  usePhotoOutput,
} from 'react-native-vision-camera';

import * as MediaLibrary from 'expo-media-library/legacy';

import Svg, {
  Defs,
  Mask,
  Rect,
  Ellipse,
} from 'react-native-svg';

import { File } from 'expo-file-system';

import {
  TextInput,
} from 'react-native';


export default function CameraScreen() {

  // ------------------------------------------
  // 1. SCREEN DIMENSIONS
  // ------------------------------------------

  const { width, height } = useWindowDimensions();


  // ------------------------------------------
  // 2. CAMERA PERMISSION
  // ------------------------------------------

  const {
    hasPermission,
    requestPermission,
  } = useCameraPermission();


  // ------------------------------------------
  // 3. SELECT FRONT CAMERA
  // ------------------------------------------

  const device = useCameraDevice('front');


  // ------------------------------------------
  // 4. CREATE PHOTO OUTPUT
  // ------------------------------------------

  const photoOutput = usePhotoOutput({});


  // ------------------------------------------
  // 5. STATES
  // ------------------------------------------

  const [imageUri, setImageUri] = useState(null);

  const [galleryUri, setGalleryUri] = useState(null);

  const [assetId, setAssetId] = useState(null);

  const [loading, setLoading] = useState(false);

  const [status, setStatus] = useState('Camera ready');

  const [pendingUploadUri, setPendingUploadUri] = useState(null);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploading, setUploading] = useState(false);

  const [customName, setCustomName] = useState('');


  // ------------------------------------------
  // 6. REQUEST CAMERA PERMISSION
  // ------------------------------------------

  const handleCameraPermission = async () => {

    try {

      const granted = await requestPermission();

      if (granted) {

        setStatus('Camera permission granted');

      } else {

        setStatus('Camera permission denied');

      }

    } catch (error) {

      console.log('Camera permission error:', error);

    }

  };

  const SERVER_URL =
    'http://enter-ur-ipv4-addr/camera-upload/upload.php';

  const uploadImage = async (originalUri, customName) => {
    try {
      setUploading(true);
      setUploadStatus('Uploading photo...');

      const imageFile = new File(originalUri);
      const formData = new FormData();

      formData.append('photo', imageFile, 'attendance.jpg');
      formData.append('customName', customName);

      const response = await fetch(SERVER_URL, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Upload failed');
      }

      console.log('Upload successful:', result);
      console.log('Server filename:', result.fileName);

      setPendingUploadUri(null);
      setUploadStatus(`Uploaded: ${result.fileName}`);

      return result;

    } catch (error) {
      console.error('Image upload failed:', error);

      // Keep the original photo URI for retry
      setPendingUploadUri(originalUri);
      setUploadStatus('Upload failed. Please retry.');

      throw error;

    } finally {
      setUploading(false);
    }
  };



  // Retry Upload Function 

  const retryUpload = async () => {
  if (!pendingUploadUri || uploading) {
    return;
  }

  try {
    await uploadImage(
      pendingUploadUri,
      'employee_attendance'
    );
  } catch (error) {
    console.log('Retry failed. Photo is still pending.');
    }
  };


  // ------------------------------------------
  // 7. CAPTURE PHOTO AND SAVE TO GALLERY
  // ------------------------------------------

  const capturePhoto = async () => {

    try {

      setLoading(true);

      setStatus('Capturing attendance photo...');


      // STEP 1: CAPTURE PHOTO

      const photo = await photoOutput.capturePhotoToFile(
        {
          flashMode: 'off',
        },
        {}
      );

      console.log('Photo captured!');


      // STEP 2: GET FILE PATH

      const filePath = photo.filePath;

      console.log('File path:', filePath);


      // STEP 3: GET ORIGINAL IMAGE URI

      const originalUri = `file://${filePath}`;

      setImageUri(originalUri);

      console.log('Original Image URI:', originalUri);

       // Save URI so that it can be retried if upload fails
        setPendingUploadUri(originalUri);

        // Upload to server
        try {
          const finalName = customName.trim() || 'attendance';

          console.log('Custom filename:', finalName);

          await uploadImage(originalUri, finalName);

          // await uploadImage(originalUri, 'employee_attendance');
        } catch (error) {
          console.log('Photo is waiting for retry.');
        }

      // STEP 4: REQUEST GALLERY PERMISSION

      setStatus('Requesting gallery permission...');

      const permission =
        await MediaLibrary.requestPermissionsAsync();

      if (!permission.granted) {

        throw new Error('Gallery permission denied');

      }


      // STEP 5: SAVE IMAGE INTO GALLERY

      setStatus('Saving photo to gallery...');

      const asset = await MediaLibrary.createAssetAsync(
        originalUri
      );

      console.log('Image saved to gallery!');


      // STEP 6: GET GALLERY ASSET ID

      const savedAssetId = asset.id;

      setAssetId(savedAssetId);

      console.log('Gallery Asset ID:', savedAssetId);


      // STEP 7: GET GALLERY IMAGE URI

      const savedGalleryUri = asset.uri;

      setGalleryUri(savedGalleryUri);

      console.log('Gallery Image URI:', savedGalleryUri);


      // STEP 8: UPDATE STATUS

      setStatus(
        'Attendance photo captured and saved successfully'
      );

    } catch (error) {

      console.log('Camera/Gallery Error:', error);

      setStatus(error.message || 'Operation failed');

    } finally {

      setLoading(false);

    }

  };


  // ------------------------------------------
  // 8. CAMERA PERMISSION SCREEN
  // ------------------------------------------

  if (!hasPermission) {

    return (

      <View style={styles.center}>

        <Text style={styles.title}>
          Camera Permission Required
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={handleCameraPermission}
        >

          <Text style={styles.buttonText}>
            Grant Camera Permission
          </Text>

        </TouchableOpacity>

      </View>

    );

  }


  // ------------------------------------------
  // 9. CAMERA DEVICE CHECK
  // ------------------------------------------

  if (device == null) {

    return (

      <View style={styles.center}>

        <Text style={styles.title}>
          Front Camera Not Available
        </Text>

      </View>

    );

  }


  // ------------------------------------------
  // 10. MAIN CAMERA UI
  // ------------------------------------------

  return (

    <View style={styles.container}>


      {/* LIVE FRONT CAMERA PREVIEW */}

      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        outputs={[photoOutput]}
        isActive={true}
      />


      {/* -------------------------------- */}
      {/* CIRCULAR TRANSPARENT CAMERA MASK */}
      {/* -------------------------------- */}

      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      >

        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
        >

          <Defs>

            <Mask id="faceMask">

              {/* White means overlay is visible */}

              <Rect
                x="0"
                y="0"
                width={width}
                height={height}
                fill="white"
              />

              {/* Black creates transparent face opening */}

              <Ellipse
                cx={width / 2}
                cy={height * 0.43}
                rx={width * 0.34}
                ry={height * 0.23}
                fill="black"
              />

            </Mask>

          </Defs>


          {/* DARK OVERLAY OUTSIDE FACE GUIDE */}

          <Rect
            x="0"
            y="0"
            width={width}
            height={height}
            fill="black"
            fillOpacity={0.65}
            mask="url(#faceMask)"
          />


          {/* WHITE FACE GUIDE BORDER */}

          <Ellipse
            cx={width / 2}
            cy={height * 0.43}
            rx={width * 0.34}
            ry={height * 0.23}
            stroke="white"
            strokeWidth="3"
            fill="none"
          />

        </Svg>

      </View>


      {/* -------------------------------- */}
      {/* ATTENDANCE INSTRUCTIONS */}
      {/* -------------------------------- */}

      <View
        style={styles.maskInstruction}
        pointerEvents="none"
      >

        <Text style={styles.instructionTitle}>
          Attendance Verification
        </Text>

        <Text style={styles.instructionText}>
          Position your face inside the circle
        </Text>

      </View>


      {/* -------------------------------- */}
      {/* STATUS */}
      {/* -------------------------------- */}

      <View style={styles.statusContainer}>

        <Text style={styles.statusText}>
          {status}
        </Text>

      </View>


      {/* -------------------------------- */}
      {/* CAPTURED IMAGE AND URI DETAILS */}
      {/* -------------------------------- */}

      {imageUri && (

        <View style={styles.imageContainer}>

          <ScrollView>

            <Text style={styles.sectionTitle}>
              Captured Attendance Photo
            </Text>


            <Image
              source={{ uri: imageUri }}
              style={styles.preview}
              resizeMode="contain"
            />


            <Text style={styles.label}>
              Original Image URI:
            </Text>

            <Text selectable style={styles.info}>
              {imageUri}
            </Text>


            <Text style={styles.label}>
              Gallery Asset ID:
            </Text>

            <Text selectable style={styles.info}>
              {assetId || 'Not available'}
            </Text>


            <Text style={styles.label}>
              Gallery Image URI:
            </Text>

            <Text selectable style={styles.info}>
              {galleryUri || 'Not available'}
            </Text>

          </ScrollView>

        </View>

      )}



      {/* -------------------------------- */}
      {/* CAPTURE ATTENDANCE BUTTON */}
      {/* -------------------------------- */}

      <View style={styles.bottomContainer}>

        {/* Custom Filename Input */}
        <View style={styles.filenameContainer}>

          <Text style={styles.filenameLabel}>
            Custom Image Filename
          </Text>

          <TextInput
            style={styles.filenameInput}
            value={customName}
            onChangeText={setCustomName}
            placeholder="Enter filename (optional)"
            placeholderTextColor="#888"
            autoCapitalize="none"
            autoCorrect={false}
          />

          {/* <Text style={styles.filenameHint}>
            Leave empty to use the default name: attendance
          </Text> */}

        </View>

        <TouchableOpacity
          style={[
            styles.captureButton,
            loading && styles.disabledButton,
          ]}
          onPress={capturePhoto}
          disabled={loading}
        >

          {loading ? (

            <ActivityIndicator color="white" />

          ) : (

            <Text style={styles.buttonText}>
              Capture Attendance
            </Text>

          )}

        </TouchableOpacity>

        {pendingUploadUri && (
          <TouchableOpacity
            style={styles.retryButton}
            onPress={retryUpload}
            disabled={uploading}
          >
            <Text style={styles.retryButtonText}>
              {uploading ? 'Uploading...' : 'Retry Upload'}
            </Text>
          </TouchableOpacity>
        )}

        {uploadStatus !== '' && (
          <Text style={styles.uploadStatus}>
            {uploadStatus}
          </Text>
        )}

      </View>

    </View>

  );

}


// ------------------------------------------
// 11. STYLES
// ------------------------------------------

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: 'black',
  },

  center: {
    flex: 1,
    backgroundColor: 'black',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  title: {
    color: 'white',
    fontSize: 20,
    marginBottom: 20,
    textAlign: 'center',
  },

  maskInstruction: {
    position: 'absolute',
    top: 90,
    width: '100%',
    alignItems: 'center',
  },

  instructionTitle: {
    color: 'white',
    fontSize: 21,
    fontWeight: 'bold',
    marginBottom: 10,
  },

  instructionText: {
    color: 'white',
    fontSize: 15,
    backgroundColor: '#00000066',
    padding: 8,
    borderRadius: 8,
  },

  statusContainer: {
    position: 'absolute',
    top: 160,
    alignSelf: 'center',
    backgroundColor: '#000000CC',
    padding: 10,
    borderRadius: 10,
  },

  statusText: {
    color: 'white',
    fontSize: 12,
    textAlign: 'center',
  },

  imageContainer: {
    position: 'absolute',
    top: 200,
    left: 15,
    right: 15,
    bottom: 120,
    backgroundColor: '#FFFFFFF2',
    borderRadius: 12,
    padding: 12,
  },

  sectionTitle: {
    color: 'black',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },

  preview: {
    width: '100%',
    height: 180,
    backgroundColor: '#DDDDDD',
    borderRadius: 10,
  },

  label: {
    color: '#222222',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 12,
  },

  info: {
    color: '#333333',
    fontSize: 12,
    marginTop: 5,
  },

  bottomContainer: {
    position: 'absolute',
    bottom: 35,
    alignSelf: 'center',
  },

  captureButton: {
    backgroundColor: '#1976D2',
    paddingVertical: 17,
    paddingHorizontal: 30,
    borderRadius: 30,
    minWidth: 230,
    alignItems: 'center',
  },

  disabledButton: {
    opacity: 0.6,
  },

  button: {
    backgroundColor: '#1976D2',
    padding: 15,
    borderRadius: 10,
  },

  buttonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: 'bold',
  },

  retryButton: {
    backgroundColor: '#E67E22',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
    marginHorizontal: 25,
  },

  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },

  uploadStatus: {
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 10,
  },

  filenameContainer: {
  width: '90%',
  alignSelf: 'center',
  marginBottom: 15,
},

filenameLabel: {
  color: 'white',
  fontSize: 16,
  fontWeight: 'bold',
  marginBottom: 8,
},

filenameInput: {
  backgroundColor: 'white',
  color: 'black',
  padding: 12,
  borderRadius: 8,
  fontSize: 16,
},

filenameHint: {
  color: '#DDDDDD',
  fontSize: 12,
  marginTop: 5,
},

});
