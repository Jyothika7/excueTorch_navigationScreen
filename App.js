import * as React from "react"
import { NavigationContainer } from "@react-navigation/native"
import { createStackNavigator } from "@react-navigation/stack"

import Home from "./screens/Home"

import CameraScreen from "./screens/CameraScreen"
import NativeFaceDetectorScreen from "./screens/NativeFaceDetectorScreen"
import RandomActionChallengeScreen from "./screens/RandomActionChallengeScreen"

import ImageSimilarityScreen from "./screens/ImageSimilarityScreen"
import ImageClassificationScreen from "./screens/ImageClassificationScreen"
import ObjectDetectionScreen from "./screens/ObjectDetectionScreen"
import PoseDetectionScreen from "./screens/PoseDetectionScreen"
import OCRScreen from "./screens/OCRScreen"
import SemanticSegmentationScreen from "./screens/SemanticSegmentationScreen"
import InstanceSegmentationScreen from "./screens/InstanceSegmentationScreen"
import StyleTransferScreen from "./screens/StyleTransferScreen"
import TextToImageScreen from "./screens/TextToImageScreen"
import ImageInpaintingScreen from "./screens/ImageInpaintingScreen"
import CameraIntegrationScreen from "./screens/CameraIntegrationScreen"









const Stack = createStackNavigator()

const App = () => {
return (
<NavigationContainer>
<Stack.Navigator screenOptions={{ headerShown : false }}>

<Stack.Screen name="Home" component={Home} />

<Stack.Screen name="CameraScreen" component={CameraScreen} />

<Stack.Screen name="NativeFaceDetectorScreen" component={NativeFaceDetectorScreen} />

<Stack.Screen name="RandomActionChallengeScreen" component={RandomActionChallengeScreen} />

<Stack.Screen name="ImageSimilarityScreen" component={ImageSimilarityScreen} />

<Stack.Screen name="ImageClassificationScreen" component={ImageClassificationScreen} />

<Stack.Screen name="ObjectDetectionScreen" component={ObjectDetectionScreen} />

<Stack.Screen name="PoseDetectionScreen" component={PoseDetectionScreen} />

<Stack.Screen name="OCRScreen" component={OCRScreen} />

<Stack.Screen name="SemanticSegmentationScreen" component={SemanticSegmentationScreen} />

<Stack.Screen name="InstanceSegmentationScreen" component={InstanceSegmentationScreen} />

<Stack.Screen name="StyleTransferScreen" component={StyleTransferScreen} />

<Stack.Screen name="TextToImageScreen" component={TextToImageScreen} />

<Stack.Screen name="ImageInpaintingScreen" component={ImageInpaintingScreen} />

<Stack.Screen name="CameraIntegrationScreen" component={CameraIntegrationScreen} />


</Stack.Navigator>
</NavigationContainer>
)
}

export default App
