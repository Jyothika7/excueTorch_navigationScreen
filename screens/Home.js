import React from 'react';
import {View, StyleSheet,Text, ScrollView} from 'react-native';


import {  TouchableOpacity  } from "react-native";
import { useNavigation } from "@react-navigation/native"

const Home = (props) => {
const navigation = useNavigation()

 
const GotoScreen1 = () => {
console.log("Button Clicked");
navigation.navigate("CameraScreen");
}

const GotoNFD = () => {
console.log("Button Clicked");
navigation.navigate("NativeFaceDetectorScreen");
}

const GotoRAC = () => {
console.log("Button Clicked");
navigation.navigate("RandomActionChallengeScreen");
}

const GotoISS = () => {
console.log("Button Clicked");
navigation.navigate("ImageSimilarityScreen");
}

const GotoICS = () => {
console.log("Button Clicked");
navigation.navigate("ImageClassificationScreen");
}

const GotoODS = () => {
console.log("Button Clicked");
navigation.navigate("ObjectDetectionScreen");
}

const GotoPDS = () => {
console.log("Button Clicked");
navigation.navigate("PoseDetectionScreen");
}

const GotoOCR = () => {
console.log("Button Clicked");
navigation.navigate("OCRScreen");
}

const GotoSSS = () => {
console.log("Button Clicked");
navigation.navigate("SemanticSegmentationScreen");
}

const GotoInstance = () => {
console.log("Button Clicked");
navigation.navigate("InstanceSegmentationScreen");
}

const GotoSTS = () => {
console.log("Button Clicked");
navigation.navigate("StyleTransferScreen");
}

const GotoTTIS = () => {
console.log("Button Clicked");
navigation.navigate("TextToImageScreen");
}

const GotoIIS = () => {
console.log("Button Clicked");
navigation.navigate("ImageInpaintingScreen");
}

const GotoCIS = () => {
console.log("Button Clicked");
navigation.navigate("CameraIntegrationScreen");
}











return (

<View style={styles.container}>

    <Text style={styles.title}>Home page </Text>

    <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
    >


    <View style={styles.outerbutton}>

        <TouchableOpacity
        onPress={() =>  GotoScreen1() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        CameraScreen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoNFD() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        FaceDetector Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoRAC() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Random Action Challenge Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoISS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Image Similarity Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoICS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Image Classification Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoODS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Object Detection Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoPDS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Pose and Keypoint Detection Screen
        </Text>
        </TouchableOpacity>

                <TouchableOpacity
        onPress={() =>  GotoOCR() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        OCR Screen
        </Text>
        </TouchableOpacity>

                <TouchableOpacity
        onPress={() =>  GotoSSS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Semantic Segmentation Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoInstance() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Instance Segmentation Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoSTS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Style Transfer Screen
        </Text>
        </TouchableOpacity>

                <TouchableOpacity
        onPress={() =>  GotoTTIS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Text to Image Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoIIS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Image In Painting Screen
        </Text>
        </TouchableOpacity>

        <TouchableOpacity
        onPress={() =>  GotoCIS() }
        style={styles.innerbutton}>
        <Text style={styles.innerbuttontext}>
        Camera Integration Screen
        </Text>
        </TouchableOpacity>








    </View>
    </ScrollView>
</View>
);
}

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    paddingTop: 25,
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#102C57',
    textAlign: 'center',
    marginBottom: 20,
  },

  scrollView: {
    flex: 1,
    width: '100%',
  },

  scrollContent: {
    paddingHorizontal: 12,
    paddingBottom: 30,
  },

  outerbutton: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'stretch',
    width: '100%',
  },

  innerbutton: {
    width: '48%',
    minHeight: 100,
    paddingHorizontal: 10,
    paddingVertical: 15,
    marginBottom: 12,
    backgroundColor: '#102C57',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },

  innerbuttontext: {
    color: '#E0AF6C',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },

});

export default Home;
