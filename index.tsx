import React, { useState } from 'react';
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { jwtDecode } from 'jwt-decode';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons'; // <-- Added for the eye icon

// API CONFIG
const API_BASE_URL = 'https://wave-replica-backend.onrender.com/api/v1';

// FETCH WITH TIMEOUT
const fetchWithTimeout = async (url: string, options: any = {}, timeout = 15000) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
};

// FETCH WITH RETRY
const fetchWithRetry = async (url: string, options: any, retries = 2) => {
  try {
    return await fetchWithTimeout(url, options);
  } catch (error) {
    if (retries > 0) {
      console.log(`Retrying... (${retries})`);
      await new Promise(res => setTimeout(res, 2000));
      return fetchWithRetry(url, options, retries - 1);
    }
    throw error;
  }
};

// LOGIN API
const loginRequest = async (email: string, password: string) => {
  const response = await fetchWithRetry(`${API_BASE_URL}/auth/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.message || data?.error || 'Invalid email or password');
  }

  return data;
};

// COMPONENT
export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false); // <-- Added state for visibility toggle

  const router = useRouter();

  // LOGIN HANDLER
  const handleLogin = async () => {
    let emailError = '';
    let passwordError = '';

    if (!email) emailError = 'Email is required';
    if (!password) passwordError = 'Password is required';

    if (emailError || passwordError) {
      setErrors({ email: emailError, password: passwordError });
      return;
    }

    setErrors({ email: '', password: '' });
    setIsLoading(true);

    try {
      //  Check internet
      const netState = await NetInfo.fetch();
      if (!netState.isConnected) {
        throw new Error('No internet connection');
      }

      console.log("Calling API:", `${API_BASE_URL}/auth/`);

      const data = await loginRequest(email, password);

      const token = data.token;
      if (!token) throw new Error('No token received from server');

      //  Safe decode
      let decodedData;
      try {
        decodedData = jwtDecode(token);
      } catch {
        throw new Error('Invalid token received');
      }

      //  Save data
      await AsyncStorage.multiSet([
        ['authToken', token],
        ['userData', JSON.stringify(decodedData)],
      ]);

      console.log("Login success:", decodedData);

      router.replace('/dashboard');

    } catch (error: any) {
      console.log("FULL LOGIN ERROR:", error);

      let message = 'Something went wrong';

      if (error.name === 'AbortError') {
        message = 'Server timeout. Try again.';
      } else if (error.message.includes('Network')) {
        message = 'Network error. Check your connection.';
      } else {
        message = error.message;
      }

      Alert.alert('Login Failed', message);

    } finally {
      setIsLoading(false);
    }
  };

  // UI
  return (
    <SafeAreaView style={styles.mainContainer}>
      {/* Forces the battery and time icons to be black */}
      <StatusBar style="dark" backgroundColor="#ffffff" translucent={false} />

      <ScrollView contentContainerStyle={styles.centerLayout}>
        <View style={styles.formBox}>

          <Image
            source={require('../../assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />

          <Text style={styles.formTitle}>Sign in</Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={[styles.input, errors.email ? styles.inputError : null]}
            placeholder="your.email@example.com"
            placeholderTextColor="#94A3B8"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setErrors({ ...errors, email: '' });
            }}
          />
          {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

          <Text style={styles.label}>Password</Text>
          <View style={[styles.passwordContainer, errors.password ? styles.inputError : null]}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Enter your password"
              placeholderTextColor="#94A3B8"
              secureTextEntry={!showPassword} // <-- Toggles based on state
              autoCapitalize="none"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setErrors({ ...errors, password: '' });
              }}
            />
            {/* Added Eye Icon Button */}
            <TouchableOpacity 
              style={styles.eyeIconContainer} 
              onPress={() => setShowPassword(!showPassword)}
            >
              <Ionicons 
                name={showPassword ? 'eye-off' : 'eye'} 
                size={22} 
                color="#94A3B8" 
              />
            </TouchableOpacity>
          </View>
          {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}

          <TouchableOpacity>
            <Text style={styles.forgotText}>Forgot it?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleLogin}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Sign in</Text>
            )}
          </TouchableOpacity>

          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>Having trouble signing in? </Text>
            <TouchableOpacity>
              <Text style={styles.supportLink}>Contact support ↗</Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// STYLES
const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? 25 : 0, 
  },
  centerLayout: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  formBox: {
    width: '100%',
    maxWidth: 400,
  },
  logo: {
    width: 240,
    height: 70,
    alignSelf: 'center',
    marginBottom: 20,
  },
  formTitle: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#000000',
    marginBottom: 30,
    textAlign: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 8,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 16,
    fontSize: 16,
    marginBottom: 5,
    color: '#000000', 
  },
  inputError: {
    borderColor: '#ef4444',
  },
  errorText: {
    color: '#ef4444',
    fontSize: 12,
    marginBottom: 15,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 16,
    marginBottom: 5,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    color: '#000000', 
  },
  eyeIconContainer: {
    padding: 4, // Ensures the icon has a slightly larger touch target area
  },
  forgotText: {
    color: '#0055b8',
    fontWeight: 'bold',
    marginBottom: 30,
  },
  primaryButton: {
    height: 50,
    backgroundColor: '#0055b8',
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    marginTop: 20,
  },
  footerText: {
    color: '#64748b',
  },
  supportLink: {
    color: '#0055b8',
    fontWeight: 'bold',
  },
});