import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Dashboard: undefined;
  Appointments: {
    openCreate?: boolean;
    prefillPatientPhone?: string;
    prefillPatientName?: string;
    prefillKey?: string;
  } | undefined;
  Clinics: undefined;
  Patients: {
    openPrescriptionPatientId?: number;
    openPrescriptionDoctorId?: number;
    openPrescriptionPatientName?: string;
    openPrescriptionRequestKey?: string;
  } | undefined;
  CalendarView: undefined;
};

export type PatientTabParamList = {
  PatientHome: undefined;
  PatientAppointments: {
    openCreate?: boolean;
    prefillSpecialization?: string;
    openDoctorSearch?: boolean;
    returnHomeOnDoctorSearchClose?: boolean;
    focusAppointmentId?: number;
    autoOpenMenu?: boolean;
    openRescheduleAppointmentId?: number;
  } | undefined;
  PatientAnnouncements: undefined;
  PatientRecords: undefined;
  PatientWellness: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  DoctorSignup: undefined;
  DoctorOnboarding: undefined;
  PatientOtp: {
    phone: string;
    purpose: 'SET_PASSWORD_FIRST_TIME' | 'RESET_PASSWORD';
    forgotPasswordMode: boolean;
  };
  PatientResetPassword: {
    phone: string;
    verificationToken: string;
    purpose: 'SET_PASSWORD_FIRST_TIME' | 'RESET_PASSWORD';
  };
  DoctorForgotPasswordOtp: {
    email: string;
    resendAfterSeconds?: number;
  };
  DoctorResetPassword: {
    email: string;
    verificationToken: string;
  };
  DoctorMain: NavigatorScreenParams<MainTabParamList> | undefined;
  PatientMain: NavigatorScreenParams<PatientTabParamList> | undefined;
  Chat: { patientId: number; doctorId: number; patientName: string; viewer?: 'DOCTOR' | 'PATIENT'; profilePicUrl?: string | null };
  Profile: undefined;
  StaffList: undefined;
  StaffForm: {
    mode: 'create' | 'edit';
    staff?: {
      staff_id: number;
      name: string | null;
      email: string | null;
      role: string | null;
      status: string | null;
      valid_from: string | null;
      valid_to: string | null;
      clinic_id: number | null;
      clinic_name?: string | null;
      doctor_whatsapp_number?: string | null;
    };
  };
  PatientProfile: undefined;
  AccountDeletionRequest: undefined;
  PatientDetails: { patientId: number };
  DoctorAnnouncements: undefined;
};
