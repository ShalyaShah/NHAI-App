import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TouchableOpacity, 
  ScrollView, 
  StatusBar, 
  SafeAreaView, 
  Alert,
  ActivityIndicator,
  Dimensions
} from 'react-native';
import { COLORS, GLOBAL_STYLES } from './assets/custom_styles';
import LivenessScanner from './components/LivenessScanner';

const { width } = Dimensions.get('window');
import { 
  getRegisteredProfile, 
  saveRegisteredProfile, 
  deleteRegisteredProfile,
  getOfflineLogs, 
  addOfflineLog, 
  syncAndPurgeLogs,
  resetAllLogs 
} from './services/SyncService';
import { generateFaceSignature, compareFaceSignatures } from './services/FaceEngine';
import { Platform } from 'react-native';

// Safe Require for Expo Location on Web/Native
let Location = null;
try {
  if (Platform.OS !== 'web') {
    Location = require('expo-location');
  }
} catch (e) {
  console.warn("Failed to load expo-location:", e);
}

import { 
  Shield, 
  UserCheck, 
  Database, 
  Wifi, 
  WifiOff, 
  RefreshCw, 
  MapPin, 
  CheckCircle2, 
  AlertOctagon, 
  Trash2, 
  Calendar,
  Layers,
  Lock,
  Cpu
} from 'lucide-react-native';

export default function App() {
  const [currentScreen, setCurrentScreen] = useState('DASHBOARD'); // DASHBOARD, ENROLL, CLOCK_IN, LEDGER
  const [isOnline, setIsOnline] = useState(false); // Simulate offline behavior
  const [userProfile, setUserProfile] = useState(null);
  const [offlineLogs, setOfflineLogs] = useState([]);
  const [location, setLocation] = useState(null);
  const [customAlert, setCustomAlert] = useState(null); // Custom premium alert modal
  
  // Custom Alert helper replacing native dialogs
  const showAlert = (title, message, buttons = null) => {
    setCustomAlert({
      title,
      message,
      buttons: buttons || [{ text: "OK", onPress: () => setCustomAlert(null) }]
    });
  };
  
  // Sync Animation State
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncStatusText, setSyncStatusText] = useState('');
  const [syncPhase, setSyncPhase] = useState(''); // UPLOADING, INTEGRITY_CHECK, PURGING

  // Load profile and logs on start
  useEffect(() => {
    loadAppState();
    requestLocationPermission();
  }, []);

  const loadAppState = async () => {
    const profile = await getRegisteredProfile();
    const logs = await getOfflineLogs();
    setUserProfile(profile);
    setOfflineLogs(logs);
  };

  const requestLocationPermission = async () => {
    try {
      if (Platform.OS === 'web') {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              setLocation({
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
              });
            },
            (error) => {
              console.warn("Browser geolocation failed, defaulting to Delhi:", error);
            }
          );
        }
        return;
      }

      if (Location && Location.requestForegroundPermissionsAsync) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({});
          setLocation(loc.coords);
        }
      }
    } catch (e) {
      console.warn("Location permission failed, defaulting to NHAI site coordinates");
    }
  };

  // Face Registration Complete
  const handleEnrollmentComplete = async (result) => {
    if (result.success) {
      const faceSig = generateFaceSignature(); // Create base reference signature
      const newProfile = {
        userId: 'NHAI-EMP-007',
        userName: 'Aditya Sharma',
        registeredAt: new Date().toISOString(),
        faceSignature: faceSig,
      };
      
      await saveRegisteredProfile(newProfile);
      setUserProfile(newProfile);
      
      showAlert(
        "ENROLLMENT SUCCESSFUL", 
        "128-bit offline face signature vector compiled securely in the encrypted storage.",
        [{ text: "ENTER DASHBOARD", onPress: () => setCurrentScreen('DASHBOARD') }]
      );
    }
  };

  // Clock-in / Verification Complete
  const handleClockInComplete = async (result) => {
    if (result.success) {
      if (!userProfile) {
        showAlert("SYSTEM ERROR", "No biometric template enrolled. Please register a face first.");
        setCurrentScreen('DASHBOARD');
        return;
      }

      // 1. Perform Edge AI facial match completely client-side in <200ms
      const testSig = generateFaceSignature();
      const matchResult = compareFaceSignatures(userProfile.faceSignature, testSig);

      if (matchResult.isMatch) {
        // 2. Fetch current GPS location tag
        let gpsCoords = { latitude: 28.6139, longitude: 77.2090 }; // default Delhi NHAI site
        if (Platform.OS === 'web') {
          if (location) {
            gpsCoords = { latitude: location.latitude, longitude: location.longitude };
          }
        } else {
          try {
            if (Location && Location.getCurrentPositionAsync) {
              const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
              gpsCoords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
            }
          } catch (e) {
            if (location) {
              gpsCoords = { latitude: location.latitude, longitude: location.longitude };
            }
          }
        }

        // 3. Queue clock-in locally in the offline ledger
        const logEntry = {
          userId: userProfile.userId,
          userName: userProfile.userName,
          location: gpsCoords,
          livenessConfidence: result.livenessConfidence,
          matchingConfidence: matchResult.confidence,
          status: 'SUCCESS',
        };

        await addOfflineLog(logEntry);
        await loadAppState();

        showAlert(
          "ACCESS GRANTED",
          `Authenticated completely OFFLINE!\nMatch Confidence: ${(matchResult.confidence * 100).toFixed(1)}%\nLiveness: ${(result.livenessConfidence * 100).toFixed(1)}%\n\nTransaction logged in offline queue.`,
          [{ text: "OK", onPress: () => setCurrentScreen('DASHBOARD') }]
        );
      } else {
        // Log a failed match attempt
        const logEntry = {
          userId: 'UNKNOWN',
          userName: 'INTRUDER / SPOOFING ATTEMPT',
          location: { latitude: 28.6139, longitude: 77.2090 },
          livenessConfidence: result.livenessConfidence,
          matchingConfidence: matchResult.confidence,
          status: 'FAILED',
        };
        await addOfflineLog(logEntry);
        await loadAppState();

        showAlert(
          "ACCESS DENIED",
          "Biometric matching failed. Biometric profile does not match the enrolled profile.",
          [{ text: "OK", onPress: () => setCurrentScreen('DASHBOARD') }]
        );
      }
    }
  };


  // Sync and Purge handler
  const handleSyncLogs = async () => {
    if (!isOnline) {
      showAlert(
        "NETWORK ERROR",
        "Device is currently in offline mode. Please toggle network state to 'ONLINE' first to connect to AWS Datalake 3.0 backend."
      );
      return;
    }

    const unsyncedCount = offlineLogs.filter(log => !log.isSynced).length;
    if (unsyncedCount === 0) {
      showAlert("UP TO DATE", "All offline logs are already synchronized to AWS.");
      return;
    }

    setSyncing(true);
    setSyncProgress(0);
    setSyncStatusText('Initializing connection...');

    const res = await syncAndPurgeLogs((progress, phase, text) => {
      setSyncProgress(Math.round(progress));
      setSyncPhase(phase);
      setSyncStatusText(text);
    });

    setSyncing(false);
    await loadAppState();

    if (res.success) {
      showAlert(
        "AWS DATALAKE SYNC COMPLETE",
        `Successfully synced ${res.syncedCount} records!\n\nAll captured face photograph blobs have been PURGED from the local cache to maintain absolute data privacy compliance.`
      );
    } else {
      showAlert("SYNC ERROR", "Failed to upload logs to AWS Datalake server.");
    }
  };


  // Developer Reset
  const handleDeveloperReset = async () => {
    showAlert(
      "DEVELOPER FACTORY RESET",
      "Are you sure you want to clear enrolled profiles and wipe all attendance logs?",
      [
        { text: "Cancel", onPress: () => setCustomAlert(null) },
        { 
          text: "WIPE ALL", 
          onPress: async () => {
            await deleteRegisteredProfile();
            await resetAllLogs();
            setUserProfile(null);
            setOfflineLogs([]);
            showAlert("RESET SUCCESSFUL", "Biometric vault and local database queues cleared.");
          } 
        }
      ]
    );
  };


  return (
    <SafeAreaView style={GLOBAL_STYLES.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bgDark} />
      
      {/* Top Banner HUD */}
      <View style={styles.topHud}>
        <View style={GLOBAL_STYLES.flexRow}>
          <Shield size={20} color={COLORS.primary} style={{ marginRight: 6 }} />
          <Text style={styles.hudLogoText}>NHAI DATALAKE 3.0</Text>
        </View>
        <TouchableOpacity 
          style={[styles.networkBadge, { borderColor: isOnline ? COLORS.success : COLORS.error }]}
          onPress={() => setIsOnline(!isOnline)}
        >
          {isOnline ? (
            <>
              <Wifi size={14} color={COLORS.success} style={{ marginRight: 4 }} />
              <Text style={{ color: COLORS.success, fontSize: 11, fontWeight: '800' }}>ONLINE (AWS)</Text>
            </>
          ) : (
            <>
              <WifiOff size={14} color={COLORS.error} style={{ marginRight: 4 }} />
              <Text style={{ color: COLORS.error, fontSize: 11, fontWeight: '800' }}>OFFLINE ZONE</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Main Container */}
      {currentScreen === 'DASHBOARD' && (
        <ScrollView style={GLOBAL_STYLES.container} showsVerticalScrollIndicator={false}>
          {/* Main Title Banner */}
          <View style={styles.dashboardHeader}>
            <Text style={GLOBAL_STYLES.titleLarge}>EdgeAuth Portal</Text>
            <Text style={GLOBAL_STYLES.subtitle}>
              Secure Offline Biometric Gate for Zero-Network Environments
            </Text>
          </View>

          {/* Biometric Status Cards */}
          <View style={styles.statusRow}>
            {/* Enrollment Card */}
            <View style={[GLOBAL_STYLES.glassCard, { flex: 1, marginRight: 8, marginVertical: 0 }]}>
              <Cpu size={24} color={COLORS.primary} style={{ marginBottom: 10 }} />
              <Text style={styles.statusLabel}>EDGE ENGINE</Text>
              {userProfile ? (
                <>
                  <Text style={[styles.statusValue, { color: COLORS.success }]}>ACTIVE</Text>
                  <Text style={styles.statusSub}>Face Signature Enrolled</Text>
                </>
              ) : (
                <>
                  <Text style={[styles.statusValue, { color: COLORS.warning }]}>UNREGISTERED</Text>
                  <Text style={styles.statusSub}>Enrollment required</Text>
                </>
              )}
            </View>

            {/* Queue Status Card */}
            <View style={[GLOBAL_STYLES.glassCard, { flex: 1, marginLeft: 8, marginVertical: 0 }]}>
              <Database size={24} color={COLORS.secondary} style={{ marginBottom: 10 }} />
              <Text style={styles.statusLabel}>SYNC QUEUE</Text>
              {offlineLogs.filter(l => !l.isSynced).length > 0 ? (
                <>
                  <Text style={[styles.statusValue, { color: COLORS.warning }]}>
                    {offlineLogs.filter(l => !l.isSynced).length} PENDING
                  </Text>
                  <Text style={styles.statusSub}>Local cache unpurged</Text>
                </>
              ) : (
                <>
                  <Text style={[styles.statusValue, { color: COLORS.success }]}>0 PENDING</Text>
                  <Text style={styles.statusSub}>Biometrics fully purged</Text>
                </>
              )}
            </View>
          </View>

          {/* Secure Instruction Warning Banner if cache unpurged */}
          {offlineLogs.filter(l => !l.isSynced).length > 0 && (
            <View style={[GLOBAL_STYLES.glassCard, { borderColor: COLORS.warning, backgroundColor: 'rgba(255, 196, 0, 0.05)' }]}>
              <View style={GLOBAL_STYLES.flexRow}>
                <AlertOctagon size={20} color={COLORS.warning} style={{ marginRight: 8 }} />
                <Text style={{ color: COLORS.warning, fontWeight: '800', fontSize: 13 }}>SECURITY PROTOCOL PENDING</Text>
              </View>
              <Text style={[GLOBAL_STYLES.subtitle, { color: COLORS.textSecondary, marginTop: 5 }]}>
                {offlineLogs.filter(l => !l.isSynced).length} attendance records are stored locally with raw captured photo data. Synchronize to AWS database to automatically purge local sensitive data.
              </Text>
            </View>
          )}

          {/* Action Banners */}
          <View style={{ marginVertical: 15 }}>
            <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>GATEWAY CONTROLS</Text>
            
            {/* Clock-in Button */}
            <TouchableOpacity 
              style={[GLOBAL_STYLES.primaryButton, { backgroundColor: COLORS.primary, marginBottom: 12 }]}
              onPress={() => {
                if (!userProfile) {
                  showAlert("ENROLLMENT REQUIRED", "You must register a face profile before running Gateway clock-in verification.");
                  return;
                }
                setCurrentScreen('CLOCK_IN');
              }}
            >
              <UserCheck size={20} color={COLORS.bgDark} style={{ marginRight: 8 }} />
              <Text style={[GLOBAL_STYLES.buttonText, { color: COLORS.bgDark }]}>SECURE CLOCK-IN</Text>
            </TouchableOpacity>

            {/* Register Profile Button */}
            <TouchableOpacity 
              style={[GLOBAL_STYLES.secondaryButton, { marginBottom: 12 }]}
              onPress={() => setCurrentScreen('ENROLL')}
            >
              <Layers size={20} color={COLORS.textPrimary} style={{ marginRight: 8 }} />
              <Text style={GLOBAL_STYLES.buttonText}>
                {userProfile ? 'RE-REGISTER PROFILE' : 'NEW BIOMETRIC ENROLLMENT'}
              </Text>
            </TouchableOpacity>

            {/* Sync & Purge Console */}
            <TouchableOpacity 
              style={GLOBAL_STYLES.secondaryButton}
              onPress={() => setCurrentScreen('LEDGER')}
            >
              <Database size={20} color={COLORS.textPrimary} style={{ marginRight: 8 }} />
              <Text style={GLOBAL_STYLES.buttonText}>SYNC LEDGER CONSOLE ({offlineLogs.length})</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Stats Summary */}
          <View style={[GLOBAL_STYLES.glassCard, { marginTop: 5 }]}>
            <Text style={[styles.statusLabel, { marginBottom: 8 }]}>COMPLIANCE LEDGER SUMMARY</Text>
            <View style={GLOBAL_STYLES.spaceBetween}>
              <Text style={styles.statLabel}>Total Gates Logged:</Text>
              <Text style={styles.statValue}>{offlineLogs.length}</Text>
            </View>
            <View style={[GLOBAL_STYLES.spaceBetween, { marginTop: 6 }]}>
              <Text style={styles.statLabel}>Secured & Purged Logs:</Text>
              <Text style={[styles.statValue, { color: COLORS.success }]}>
                {offlineLogs.filter(l => l.isSynced).length}
              </Text>
            </View>
            <View style={[GLOBAL_STYLES.spaceBetween, { marginTop: 6 }]}>
              <Text style={styles.statLabel}>Local Active Cache:</Text>
              <Text style={[styles.statValue, { color: COLORS.warning }]}>
                {offlineLogs.filter(l => !l.isSynced).length} records
              </Text>
            </View>
          </View>

          {/* Developer Reset Section */}
          <TouchableOpacity 
            style={[GLOBAL_STYLES.secondaryButton, { borderColor: 'rgba(255, 23, 68, 0.2)', backgroundColor: 'rgba(255, 23, 68, 0.02)', marginVertical: 20 }]}
            onPress={handleDeveloperReset}
          >
            <Trash2 size={16} color={COLORS.error} style={{ marginRight: 8 }} />
            <Text style={[GLOBAL_STYLES.buttonText, { color: COLORS.error, fontSize: 13 }]}>WIPE & RESET EVERYTHING</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Screen: Enrollment */}
      {currentScreen === 'ENROLL' && (
        <LivenessScanner 
          mode="register"
          onVerificationComplete={handleEnrollmentComplete}
          onCancel={() => setCurrentScreen('DASHBOARD')}
        />
      )}

      {/* Screen: Clock-In */}
      {currentScreen === 'CLOCK_IN' && (
        <LivenessScanner 
          mode="clock_in"
          onVerificationComplete={handleClockInComplete}
          onCancel={() => setCurrentScreen('DASHBOARD')}
        />
      )}

      {/* Screen: Ledger / Sync Management */}
      {currentScreen === 'LEDGER' && (
        <View style={{ flex: 1 }}>
          <View style={styles.ledgerHeader}>
            <View>
              <Text style={GLOBAL_STYLES.titleMedium}>SYNC LEDGER CONSOLE</Text>
              <Text style={GLOBAL_STYLES.subtitle}>Review biometric caches & sync with AWS</Text>
            </View>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => setCurrentScreen('DASHBOARD')}
            >
              <Text style={styles.backButtonText}>BACK</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.syncActionBar}>
            <View>
              <Text style={styles.syncLabel}>PENDING TO SYNC</Text>
              <Text style={styles.syncCount}>{offlineLogs.filter(l => !l.isSynced).length} records</Text>
            </View>
            <TouchableOpacity 
              style={[
                GLOBAL_STYLES.primaryButton, 
                { backgroundColor: offlineLogs.filter(l => !l.isSynced).length === 0 ? COLORS.textMuted : COLORS.primary }
              ]}
              disabled={offlineLogs.filter(l => !l.isSynced).length === 0}
              onPress={handleSyncLogs}
            >
              <RefreshCw size={16} color={COLORS.bgDark} style={{ marginRight: 6 }} />
              <Text style={[GLOBAL_STYLES.buttonText, { color: COLORS.bgDark, fontSize: 14 }]}>SYNC TO AWS</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1, padding: 15 }} contentContainerStyle={{ paddingBottom: 30 }}>
            {offlineLogs.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Database size={48} color={COLORS.textMuted} style={{ marginBottom: 15 }} />
                <Text style={styles.emptyText}>No attendance records recorded yet.</Text>
                <Text style={styles.emptySubText}>Use Secure Clock-In to register gate check-ins.</Text>
              </View>
            ) : (
              offlineLogs.map((log) => (
                <View key={log.id} style={[
                  GLOBAL_STYLES.glassCard,
                  { borderColor: log.isSynced ? 'rgba(0, 230, 118, 0.15)' : 'rgba(255, 196, 0, 0.15)', marginVertical: 6 }
                ]}>
                  <View style={GLOBAL_STYLES.spaceBetween}>
                    <View style={GLOBAL_STYLES.flexRow}>
                      <Calendar size={14} color={COLORS.textSecondary} style={{ marginRight: 4 }} />
                      <Text style={styles.logTime}>{new Date(log.timestamp).toLocaleTimeString()}</Text>
                    </View>
                    <View style={[
                      GLOBAL_STYLES.badge, 
                      { backgroundColor: log.isSynced ? 'rgba(0, 230, 118, 0.1)' : 'rgba(255, 196, 0, 0.1)' }
                    ]}>
                      {log.isSynced ? (
                        <>
                          <CheckCircle2 size={12} color={COLORS.success} />
                          <Text style={[GLOBAL_STYLES.badgeText, { color: COLORS.success }]}>SYNCED & PURGED</Text>
                        </>
                      ) : (
                        <>
                          <AlertOctagon size={12} color={COLORS.warning} />
                          <Text style={[GLOBAL_STYLES.badgeText, { color: COLORS.warning }]}>PENDING SYNC</Text>
                        </>
                      )}
                    </View>
                  </View>

                  <View style={{ marginVertical: 8 }}>
                    <Text style={styles.logUser}>{log.userName}</Text>
                    <Text style={styles.logId}>EMP ID: {log.userId}</Text>
                  </View>

                  <View style={styles.logDetailsRow}>
                    <View style={GLOBAL_STYLES.flexRow}>
                      <MapPin size={12} color={COLORS.textSecondary} />
                      <Text style={styles.logMetaText}> {log.location.latitude.toFixed(4)}, {log.location.longitude.toFixed(4)}</Text>
                    </View>
                    <Text style={styles.logMetaText}>Similarity: {(log.matchingConfidence * 100).toFixed(0)}%</Text>
                    <Text style={styles.logMetaText}>Liveness: {(log.livenessConfidence * 100).toFixed(0)}%</Text>
                  </View>

                  <View style={[styles.payloadContainer, { backgroundColor: log.isSynced ? 'rgba(0, 230, 118, 0.03)' : 'rgba(255, 196, 0, 0.03)' }]}>
                    <Lock size={10} color={log.isSynced ? COLORS.success : COLORS.warning} style={{ marginRight: 4 }} />
                    <Text style={[
                      styles.payloadText, 
                      { color: log.isSynced ? COLORS.success : COLORS.warning }
                    ]}>
                      Biometric Cache: {log.photoPayload.substring(0, 36)}...
                    </Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      )}

      {/* Syncing Interactive Animation Overlay */}
      {syncing && (
        <View style={styles.syncOverlay}>
          <View style={styles.syncCard}>
            <Cpu size={48} color={COLORS.primary} style={styles.rotatingIcon} />
            <Text style={styles.syncProgressTitle}>{syncPhase} PROTOCOL</Text>
            <Text style={styles.syncProgressSub}>{syncStatusText}</Text>
            
            <View style={styles.progressTrack}>
              <View style={[styles.progressIndicator, { width: `${syncProgress}%` }]} />
            </View>
            <Text style={styles.syncPercentText}>{syncProgress}% COMPLETE</Text>
          </View>
        </View>
      )}
      
      {/* Custom Premium Alert Modal Overlay */}
      {customAlert && (
        <View style={styles.alertOverlay}>
          <View style={styles.alertCard}>
            <View style={GLOBAL_STYLES.flexRow}>
              <Cpu size={24} color={COLORS.primary} style={{ marginRight: 8 }} />
              <Text style={styles.alertTitle}>{customAlert.title}</Text>
            </View>
            <Text style={styles.alertMessage}>{customAlert.message}</Text>
            <View style={styles.alertButtonBar}>
              {customAlert.buttons.map((btn, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[
                    GLOBAL_STYLES.primaryButton,
                    { 
                      backgroundColor: idx === 0 ? COLORS.primary : 'rgba(255,255,255,0.05)',
                      borderColor: idx === 0 ? 'transparent' : COLORS.borderLight,
                      borderWidth: idx === 0 ? 0 : 1,
                      flex: 1,
                      marginHorizontal: 5
                    }
                  ]}
                  onPress={() => {
                    const pressHandler = btn.onPress;
                    setCustomAlert(null);
                    if (pressHandler) pressHandler();
                  }}
                >
                  <Text style={[
                    GLOBAL_STYLES.buttonText, 
                    { color: idx === 0 ? COLORS.bgDark : COLORS.textPrimary, fontSize: 13 }
                  ]}>
                    {btn.text}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topHud: {
    height: 54,
    backgroundColor: '#0F1522',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hudLogoText: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.textPrimary,
    letterSpacing: 1,
  },
  networkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  dashboardHeader: {
    marginVertical: 15,
  },
  statusRow: {
    flexDirection: 'row',
    marginVertical: 10,
  },
  statusLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 1.5,
  },
  statusValue: {
    fontSize: 18,
    fontWeight: '950',
    marginTop: 4,
  },
  statusSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.textSecondary,
    letterSpacing: 2,
  },
  statLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  statValue: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  ledgerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  backButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  backButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  syncActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.01)',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  syncLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  syncCount: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 10,
  },
  emptySubText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  logTime: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '700',
  },
  logUser: {
    fontSize: 16,
    fontWeight: '850',
    color: COLORS.textPrimary,
  },
  logId: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  logDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.03)',
    paddingTop: 8,
    marginTop: 4,
  },
  logMetaText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontFamily: 'monospace',
  },
  payloadContainer: {
    borderRadius: 8,
    padding: 6,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  payloadText: {
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  syncOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 9, 15, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  syncCard: {
    width: width * 0.85,
    backgroundColor: COLORS.bgCardLight,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.2)',
    borderRadius: 24,
    padding: 30,
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 30,
  },
  syncProgressTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.primary,
    letterSpacing: 2,
    marginTop: 15,
  },
  syncProgressSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    height: 36,
  },
  progressTrack: {
    width: '100%',
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressIndicator: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 4,
  },
  syncPercentText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
    marginTop: 10,
    letterSpacing: 1,
  },
  rotatingIcon: {
    // Rotating or pulse keyframes can be emulated or left as beautiful static glowing logo
  },
  alertOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 9, 15, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  alertCard: {
    width: width * 0.85,
    backgroundColor: COLORS.bgCardLight,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.25)',
    borderRadius: 20,
    padding: 24,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
  },
  alertTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.textPrimary,
    letterSpacing: 1,
  },
  alertMessage: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 12,
    lineHeight: 18,
  },
  alertButtonBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
  },
});

