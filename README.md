# ExecuTorch Computer Vision App

A React Native application built using **Expo, React Native VisionCamera, and ExecuTorch**. The application contains multiple computer vision and AI model implementations, with separate screens for each feature and navigation between them.

The project demonstrates image processing, object detection, facial analysis, image generation, segmentation, and real-time camera processing using on-device machine learning models.

## Table of Contents

- [Technologies Used](#technologies-used)
- [Initial Project Setup](#initial-project-setup)
- [Navigation Setup](#navigation-setup)
- [Camera Capture and Server Upload](#camera-capture-and-server-upload)
- [Facial Landmark Detection](#facial-landmark-detection)
- [Random Action Challenges](#random-action-challenges)
- [ExecuTorch Setup](#executorch-setup)
- [Computer Vision Screens](#computer-vision-screens)
  - [Image Classification](#1-image-classification)
  - [Object Detection](#2-object-detection)
  - [Pose Detection](#3-pose-detection)
  - [OCR](#4-optical-character-recognition-ocr)
  - [Semantic Segmentation](#5-semantic-segmentation)
  - [Instance Segmentation](#6-instance-segmentation)
  - [Neural Style Transfer](#7-neural-style-transfer)
  - [Image Embeddings and Similarity](#8-image-embeddings-and-similarity)
  - [Text-to-Image Generation](#9-text-to-image-generation)
  - [Image Inpainting](#10-image-inpainting)
  - [Real-Time Camera Processing](#11-real-time-camera-processing)
- [Running the Application](#running-the-application)

---

## Technologies Used

- React Native
- Expo
- JavaScript
- React Native VisionCamera
- ExecuTorch
- XAMPP (for PHP server-side image upload)

## Initial Project Setup

Create an Expo application inside the folder:

```bash
npx create-expo-app@latest --template
```

Navigate to the project directory:

```bash
cd ns
```

Start the Expo development server:

```bash
npx expo start
```

Scan the displayed QR code using Expo Go when using a compatible Expo Go workflow. Native modules requiring custom native builds need a development build instead.

## Navigation Setup

Install the required navigation dependencies:

```bash
npx expo install react-native-screens react-native-safe-area-context react-native-gesture-handler

npm install @react-navigation/native
npm install @react-navigation/stack

npm install expo-build-properties
```

### Android Build Configuration

Add the following plugin configuration inside `app.json`:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-build-properties",
        {
          "android": {
            "minSdkVersion": 26,
            "cmakeVersion": "3.31.6"
          }
        }
      ]
    ]
  }
}
```

---

## Camera Capture and Server Upload

**Screen:** `CameraScreen.js`

This screen uses React Native VisionCamera to capture photos and upload the original captured image to a server running through XAMPP.

### Install Dependencies

```bash
npm install react-native-vision-camera
npm install react-native-nitro-modules react-native-nitro-image

npx expo install expo-media-library
npx expo install react-native-svg
npx expo install expo-file-system
```

### Permissions Configuration

Add the following permissions inside `app.json`:

**iOS:**

```json
{
  "ios": {
    "infoPlist": {
      "NSCameraUsageDescription": "$(PRODUCT_NAME) needs access to your Camera to capture photos and videos.",
      "NSMicrophoneUsageDescription": "$(PRODUCT_NAME) needs access to your Microphone to record audio for video recordings."
    }
  }
}
```

**Android:**

```json
{
  "android": {
    "permissions": [
      "android.permission.CAMERA",
      "android.permission.RECORD_AUDIO"
    ]
  }
}
```

---

## Facial Landmark Detection

**Screen:** `NativeFaceDetectorScreen.js`

Detects facial features and landmarks using the VisionCamera face detector library.

### Install Dependency

```bash
npm install react-native-vision-camera-face-detector
```

---

## Random Action Challenges

**Screen:** `RandomActionChallengeScreen.js`

Implements random facial action challenges such as:

- Blink eyes.
- Turn head left.
- Turn head right.
- Perform other facial movements.

### Install Dependency

```bash
npm install react-native-vision-camera-face-detector
```

---

## ExecuTorch Setup

ExecuTorch is used to run machine learning models directly on the device.

### Install Dependencies

```bash
npm install react-native-executorch react-native-worklets react-native-blob-util
```

### Expo Configuration

Update `app.json`:

```json
{
  "expo": {
    "name": "ExecuTorchApp",
    "slug": "executorch-app",
    "newArchEnabled": true,
    "android": {
      "package": "com.example.executorchapp"
    }
  }
}
```

---

## Computer Vision Screens

### 1. Image Classification

**Screen:** `ImageClassificationScreen.js`

Classifies the contents of an input image using an image classification model.

**Dependencies:**

```bash
npx expo install expo-image-picker
npm install react-native-nitro-image react-native-nitro-modules
npx expo install @shopify/react-native-skia
```

### 2. Object Detection

**Screen:** `ObjectDetectionScreen.js`

Detects and identifies objects present in an image.

**Dependencies:**

```bash
npx expo install react-native-worklets
npm install expo-image-picker
npx expo install @shopify/react-native-skia
```

### 3. Pose Detection

**Screen:** `PoseDetectionScreen.js`

Detects human body poses and keypoints in an image.

**Dependencies:**

```bash
npx expo install expo-image-picker @shopify/react-native-skia react-native-svg
```

### 4. Optical Character Recognition (OCR)

**Screen:** `OCRScreen.js`

Extracts readable text from images using OCR capabilities.

**Dependencies:**

```bash
npx expo install expo-image-picker @shopify/react-native-skia react-native-svg
```

### 5. Semantic Segmentation

**Screen:** `SemanticSegmentationScreen.js`

Uses the **DeepLabV3 ResNet50** model to identify and segment different objects or regions in an image at the pixel level.

**Model:**
- DEEPLAB_V3_RESNET50

**Dependencies:**

```bash
npx expo install expo-image-picker @shopify/react-native-skia
```

### 6. Instance Segmentation

**Screen:** `InstanceSegmentationScreen.js`

Identifies and segments individual objects within an image.

**Models:**
- YOLO26 Nano Segmentation
- FASTSAM.S.DEFAULT (does not display object categories)

**Dependencies:**

```bash
npx expo install expo-image-picker @shopify/react-native-skia
```

### 7. Neural Style Transfer

**Screen:** `StyleTransferScreen.js`

Applies artistic styles to an input image using neural style transfer.

**Model:**
- Candy

**Dependencies:**

```bash
npx expo install expo-image-picker
npm install react-native-executorch @shopify/react-native-skia
```

### 8. Image Embeddings and Similarity

**Screen:** `ImageSimilarityScreen.js`

Generates image embeddings using CLIP and compares images based on their embedding similarity.

**Model:**
- CLIP ViT-B/32

**Dependencies:**

```bash
npx expo install expo-image-picker
npm install react-native-executorch @shopify/react-native-skia
```

### 9. Text-to-Image Generation

**Screen:** `TextToImageScreen.js`

Generates images from textual prompts using a text-to-image diffusion model.

**Model:**
- SDXS_512_DREAMSHAPER

**Dependencies:**

```bash
npm install react-native-executorch @shopify/react-native-skia
```

### 10. Image Inpainting

**Screen:** `ImageInpaintingScreen.js`

Fills a selected region of an image with generated content that matches its surrounding area.

**Model:**
- MI-GAN

**Dependencies:**

```bash
npx expo install expo-image-picker react-native-svg
```

**Note:** The inpainting mask uses grayscale values rather than RGBA.

### 11. Real-Time Camera Processing

**Screen:** `CameraIntegrationScreen.js`

Processes live camera frames and performs AI-based object detection in real time.

**Model:**
- YOLO26 Nano
- Input resolution: 384 × 384

**Technologies:**
- VisionCamera v5
- VisionCamera Resizer
- VisionCamera Worklets
- ExecuTorch

**Dependencies:**

```bash
npm install react-native-vision-camera react-native-vision-camera-resizer react-native-vision-camera-worklets react-native-nitro-modules

npx expo install expo-build-properties
```

### Expo Configuration

Add the following configuration to `app.json`:

```json
{
  "expo": {
    "android": {
      "permissions": [
        "android.permission.CAMERA"
      ]
    },
    "ios": {
      "infoPlist": {
        "NSCameraUsageDescription": "This app uses the camera for real-time AI object detection."
      }
    },
    "plugins": [
      [
        "expo-build-properties",
        {
          "android": {
            "minSdkVersion": 26
          }
        }
      ]
    ]
  }
}
```

**Note:** This implementation combines VisionCamera v5, VisionCamera Resizer, and Worklets to process camera frames and perform YOLO26 Nano object detection at 384 × 384 resolution.

---

## Running the Application

After installing the dependencies and configuring the native modules, generate and run the Android application:

```bash
npx expo prebuild
npx expo run:android
```

For subsequent development sessions, use:

```bash
npx expo start
```

For native dependency or configuration changes, rebuild the development application when required.

---

## Important Notes

- This project uses native React Native modules, so Expo Go alone may not support all implemented features.
- Use an Expo development build for VisionCamera, ExecuTorch, and other native integrations.
- Ensure the Android SDK, NDK, and CMake versions meet the native dependencies' requirements.
- Configure the required camera and media permissions before using camera-related screens.
- Ensure the PHP server and XAMPP are running when testing image uploads.
- Model availability and supported input formats depend on the respective ExecuTorch model implementation.

## Project Goal

The goal of this project is to bring multiple on-device AI and computer vision capabilities into a single React Native application, with individual screens for each model and easy navigation between different functionalities.
