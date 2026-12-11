export type AppointmentStatus = 'confirmed' | 'waiting' | 'serving' | 'completed' | 'skipped' | 'cancelled';
export type TokenStatus = 'waiting' | 'serving' | 'completed' | 'skipped' | 'cancelled';

export interface CatalogDoctor {
  id: string;
  name: string;
  department_id: string;
}

export interface CatalogDepartment {
  id: string;
  name: string;
  sort_order: number;
  doctors: CatalogDoctor[];
}

export interface Facility {
  id: string;
  name: string;
  slug: string;
  type: 'hospital' | 'dispensary';
  description: string | null;
  address: string | null;
  phone: string | null;
  departments: CatalogDepartment[];
}

export interface QueueStatus {
  queue_id: string;
  token_number: number;
  current_token_number: number | null;
  patients_ahead: number;
  appointment_status: AppointmentStatus;
  average_consultation_minutes: number | null;
  appointment_date: string;
  appointment_time: string;
  doctor_name: string;
  facility_name: string;
}

export interface Appointment {
  id: string;
  facility_id: string;
  department_id: string;
  doctor_id: string;
  appointment_date: string;
  slot_start: string;
  slot_end: string;
  status: AppointmentStatus;
  facilities?: { name: string } | null;
  departments?: { name: string } | null;
  doctors?: { name: string } | null;
  queue_tokens?: { token_number: number; status: TokenStatus }[];
  patient_profiles?: { full_name: string; phone: string | null } | null;
}
