import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

const API_BASE_URL = 'https://wave-replica-backend.onrender.com/api/v1';

export default function DashboardScreen() {
  // --- STATES ---
  const [viewMode, setViewMode] = useState<'UPLOAD' | 'SUCCESS' | 'ERROR'>('UPLOAD');
  const [scannedData, setScannedData] = useState<any>(null);

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [docType, setDocType] = useState<string>('Invoice');
  const [isUploading, setIsUploading] = useState(false);
  const [isPicking, setIsPicking] = useState(false);

  const [userName, setUserName] = useState<string>('User');
  const [userInitials, setUserInitials] = useState<string>('U');

  const documentTypes = ['Invoice', 'Bank statements'];

  // --- ANIMATION VALUES ---
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Trigger Animations when viewMode changes
  useEffect(() => {
    if (viewMode === 'SUCCESS' || viewMode === 'ERROR') {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 5,
          tension: 40,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0);
      fadeAnim.setValue(0);
    }
  }, [viewMode]);

  // USER DATA
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const storedData = await AsyncStorage.getItem('userData');
        if (storedData) {
          const parsedData = JSON.parse(storedData);
          const name = parsedData.name || parsedData.firstName || parsedData.email?.split('@')[0] || 'User';
          setUserName(name);
          setUserInitials(name.substring(0, 2).toUpperCase());
        }
      } catch (error) {
        console.log('User Data Error:', error);
      }
    };
    fetchUserData();
  }, []);

  // --- LOGOUT LOGIC (FULLY WIRED) ---
  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await AsyncStorage.multiRemove(['authToken', 'userData']);
            
            // Instantly route the user back to the main app index/login screen
            router.replace('/'); 
            
          } catch (error) {
            console.log('Error clearing storage:', error);
          }
        },
      },
    ]);
  };

  // --- IMAGE SELECTION LOGIC ---
  const pickImageFromGallery = async () => {
    setIsPicking(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Allow gallery access to upload a document.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error: any) {
      Alert.alert('Picker Error', error?.message || 'Could not open gallery.');
    } finally {
      setIsPicking(false);
    }
  };

  const takePhotoWithCamera = async () => {
    setIsPicking(true);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Allow camera access to take a photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error: any) {
      Alert.alert('Camera Error', error?.message || 'Could not open camera.');
    } finally {
      setIsPicking(false);
    }
  };

  const promptImageSelection = () => {
    Alert.alert('Select Image Source', 'Choose an option to upload your document:', [
      { text: 'Camera', onPress: takePhotoWithCamera },
      { text: 'Gallery', onPress: pickImageFromGallery },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  // --- UPLOAD LOGIC ---
  const handleUpload = async () => {
    if (!imageUri) return Alert.alert('Missing Image', 'Please select an image first.');
    setIsUploading(true);

    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) throw new Error('User not authenticated. Please login again.');

      const formData = new FormData();
      const filename = imageUri.split('/').pop() || 'upload.jpg';
      const ext = filename.split('.').pop()?.toLowerCase();
      let mimeType = 'image/jpeg';
      if (ext === 'png') mimeType = 'image/png';

      const endpoint = '/transaction/uploadDocument';
      const apiDocType = docType === 'Invoice' ? 'invoice' : 'transaction_receipt';
      const apiTitle = docType === 'Invoice' ? 'Invoice Scan' : 'Transaction receipt';

      formData.append('title', apiTitle);
      formData.append('documentType', apiDocType);
      formData.append('file', { uri: imageUri, name: filename, type: mimeType } as any);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}` },
      });

      clearTimeout(timeout);
      const rawText = await response.text();
      
      let data;
      try { data = JSON.parse(rawText); } 
      catch { throw new Error('Server returned invalid data.'); }

      if (response.status === 200 || response.status === 201 || data.status === 'success' || response.ok) {
        setScannedData(data);
        setViewMode('SUCCESS');
        setImageUri(null);
      } else {
        setViewMode('ERROR');
      }

    } catch (error: any) {
      console.log('UPLOAD ERROR:', error);
      setViewMode('ERROR');
    } finally {
      setIsUploading(false);
    }
  };

  const resetForm = () => {
    setImageUri(null);
    setScannedData(null);
    setViewMode('UPLOAD');
  };

  // --- SHARED HEADER COMPONENT ---
  const renderHeader = () => (
    <View style={styles.header}>
      <Image source={require('../../assets/images/logo.png')} style={styles.headerLogo} resizeMode="contain" />
      <View style={styles.profileCircle}>
        <Text style={styles.profileInitials}>{userInitials}</Text>
      </View>
    </View>
  );

  // ==========================================
  // RENDER: SUCCESS VIEW (WITH ANIMATIONS)
  // ==========================================
  if (viewMode === 'SUCCESS') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" backgroundColor="#ffffff" translucent={false} />
        {renderHeader()}
        
        <View style={styles.centerStatusWrap}>
          <Animated.View style={[styles.iconCircleGreen, { transform: [{ scale: scaleAnim }] }]}>
            <Text style={styles.iconText}>✓</Text>
          </Animated.View>
          
          <Animated.View style={{ opacity: fadeAnim, alignItems: 'center' }}>
            <Text style={styles.statusTitle}>Document uploaded successfully!</Text>
            <Text style={styles.statusSubtitle}>Your {docType.toLowerCase()} has been processed.</Text>
          </Animated.View>
        </View>

        <Animated.View style={[styles.bottomActions, { opacity: fadeAnim }]}>
          <TouchableOpacity style={styles.primaryButton} onPress={resetForm} activeOpacity={0.85}>
            <Text style={styles.primaryButtonText}>Upload Another Document</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.textButton} onPress={resetForm} activeOpacity={0.6}>
            <Text style={styles.closeButtonTextBottom}>Close window</Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    );
  }

  // ==========================================
  // RENDER: ERROR VIEW (WITH ANIMATIONS)
  // ==========================================
  if (viewMode === 'ERROR') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" backgroundColor="#ffffff" translucent={false} />
        {renderHeader()}
        
        <View style={styles.centerStatusWrap}>
          <Animated.View style={[styles.iconCircleRed, { transform: [{ scale: scaleAnim }] }]}>
            <Text style={styles.iconTextError}>✕</Text>
          </Animated.View>
          
          <Animated.View style={{ opacity: fadeAnim, alignItems: 'center' }}>
            <Text style={styles.statusTitle}>Failed to upload document</Text>
            <Text style={styles.statusSubtitle}>Please try uploading again.</Text>
          </Animated.View>
        </View>

        <Animated.View style={[styles.bottomActions, { opacity: fadeAnim }]}>
          <TouchableOpacity style={styles.primaryButton} onPress={resetForm} activeOpacity={0.85}>
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.textButton} onPress={resetForm} activeOpacity={0.6}>
            <Text style={styles.closeButtonTextBottom}>Close window</Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    );
  }

  // ==========================================
  // RENDER: DEFAULT UPLOAD VIEW
  // ==========================================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" backgroundColor="#ffffff" translucent={false} />
      {renderHeader()}

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeTitle}>Welcome, {userName}</Text>
          <Text style={styles.welcomeSubtitle}>Ready to scan a new document.</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.stepHeader}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>1</Text>
            </View>
            <Text style={styles.stepLabel}>Document type</Text>
          </View>

          <View style={styles.typeSelectorContainer}>
            {documentTypes.map((type) => (
              <TouchableOpacity
                key={type}
                style={[styles.typeButton, docType === type && styles.typeButtonActive]}
                onPress={() => {
                  setDocType(type);
                  resetForm();
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.typeButtonText, docType === type && styles.typeButtonTextActive]}>
                  {type}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.stepHeader}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>2</Text>
            </View>
            <Text style={styles.stepLabel}>Upload image</Text>
          </View>

          {imageUri ? (
            <View style={styles.previewWrap}>
              <Image
                source={{ uri: imageUri }}
                style={styles.imagePreview}
                resizeMode="cover"
              />
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={promptImageSelection}
                disabled={isPicking}
                activeOpacity={0.8}
              >
                {isPicking ? <ActivityIndicator color="#0055b8" /> : <Text style={styles.secondaryButtonText}>Change Image</Text>}
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.uploadPlaceholder}
              onPress={promptImageSelection}
              disabled={isPicking}
              activeOpacity={0.8}
            >
              {isPicking ? (
                <ActivityIndicator color="#0055b8" />
              ) : (
                <>
                  <View style={styles.cameraIconWrap}>
                    <Text style={styles.cameraIconText}>📷</Text>
                  </View>
                  <Text style={styles.uploadPlaceholderTitle}>Choose Image</Text>
                  <Text style={styles.uploadPlaceholderSubtitle}>Gallery or Camera, up to ~10MB</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={[styles.primaryButton, (!imageUri || isUploading) && styles.primaryButtonDisabled]}
          onPress={handleUpload}
          disabled={!imageUri || isUploading}
          activeOpacity={0.85}
        >
          {isUploading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Upload & Scan</Text>}
        </TouchableOpacity>

        {/* LOGOUT BUTTON */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.6}>
          <Text style={styles.logoutButtonText}>Log Out</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

// --- STYLES ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    // CHANGED: Set to 50 to ensure it safely clears all modern Android status bars
    paddingTop: Platform.OS === 'android' ? 50 : 0, 
  },
  header: {
    height: 64,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  headerLogo: {
    width: 130,
    height: 38,
  },
  profileCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E3A8A', 
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  profileInitials: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  welcomeSection: {
    marginBottom: 24,
    paddingHorizontal: 4,
  },
  welcomeTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  welcomeSubtitle: {
    fontSize: 15,
    color: '#64748B',
    marginTop: 4,
    fontWeight: '500',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#94A3B8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#DBEAFE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  stepBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  stepLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  typeSelectorContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  typeButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignSelf: 'flex-start',
  },
  typeButtonActive: {
    backgroundColor: '#1E3A8A',
    borderColor: '#1E3A8A',
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  typeButtonText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  typeButtonTextActive: {
    color: '#ffffff',
  },
  uploadPlaceholder: {
    height: 150,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#DBEAFE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  cameraIconText: {
    fontSize: 22,
  },
  uploadPlaceholderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  uploadPlaceholderSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 6,
    fontWeight: '500',
  },
  previewWrap: {
    alignItems: 'stretch',
  },
  imagePreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: '#E2E8F0',
  },
  secondaryButton: {
    height: 48,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#1E3A8A',
    fontWeight: '800',
    fontSize: 15,
  },
  primaryButton: {
    height: 56,
    backgroundColor: '#1E3A8A',
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  primaryButtonDisabled: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  logoutButton: {
    marginTop: 30,
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  logoutButtonText: {
    color: '#EF4444', 
    fontSize: 15,
    fontWeight: '700',
  },

  // --- STATUS SCREEN STYLES (SUCCESS/ERROR) ---
  centerStatusWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  iconCircleGreen: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#10B981', 
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  iconCircleRed: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#EF4444', 
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  iconText: {
    color: '#ffffff',
    fontSize: 52,
    fontWeight: '900',
    marginTop: 4, 
  },
  iconTextError: {
    color: '#ffffff',
    fontSize: 52,
    fontWeight: '900',
  },
  statusTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 10,
    letterSpacing: -0.5,
  },
  statusSubtitle: {
    fontSize: 16,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: 22,
  },
  bottomActions: {
    paddingHorizontal: 24,
    paddingBottom: 40, 
  },
  textButton: {
    marginTop: 20,
    alignSelf: 'center',
    paddingVertical: 10,
  },
  closeButtonTextBottom: {
    color: '#64748B',
    fontSize: 16,
    fontWeight: '700',
  },
});