export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      course_draft_spots: {
        Row: {
          created_at: string
          draft_id: string
          id: string
          position: number
          spot_id: string
        }
        Insert: {
          created_at?: string
          draft_id: string
          id?: string
          position: number
          spot_id: string
        }
        Update: {
          created_at?: string
          draft_id?: string
          id?: string
          position?: number
          spot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_draft_spots_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "course_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_draft_spots_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      course_drafts: {
        Row: {
          budget: number | null
          created_at: string
          id: string
          name: string | null
          start_location: Json | null
          taxi_preference: string | null
          updated_at: string
          user_id: string
          walking_preference: string | null
        }
        Insert: {
          budget?: number | null
          created_at?: string
          id?: string
          name?: string | null
          start_location?: Json | null
          taxi_preference?: string | null
          updated_at?: string
          user_id: string
          walking_preference?: string | null
        }
        Update: {
          budget?: number | null
          created_at?: string
          id?: string
          name?: string | null
          start_location?: Json | null
          taxi_preference?: string | null
          updated_at?: string
          user_id?: string
          walking_preference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_drafts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_likes: {
        Row: {
          course_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          user_id?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_likes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_segments: {
        Row: {
          course_id: string
          distance_m: number
          duration_minutes: number
          estimated_cost: number | null
          from_course_spot_id: string
          id: string
          position: number
          route_data: Json | null
          to_course_spot_id: string
          transport_type: string
        }
        Insert: {
          course_id: string
          distance_m?: number
          duration_minutes?: number
          estimated_cost?: number | null
          from_course_spot_id: string
          id?: string
          position: number
          route_data?: Json | null
          to_course_spot_id: string
          transport_type: string
        }
        Update: {
          course_id?: string
          distance_m?: number
          duration_minutes?: number
          estimated_cost?: number | null
          from_course_spot_id?: string
          id?: string
          position?: number
          route_data?: Json | null
          to_course_spot_id?: string
          transport_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_segments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_segments_from_course_spot_id_fkey"
            columns: ["from_course_spot_id"]
            isOneToOne: false
            referencedRelation: "course_spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_segments_to_course_spot_id_fkey"
            columns: ["to_course_spot_id"]
            isOneToOne: false
            referencedRelation: "course_spots"
            referencedColumns: ["id"]
          },
        ]
      }
      course_spots: {
        Row: {
          course_id: string
          id: string
          memo: string | null
          position: number
          spot_id: string
          stay_minutes: number | null
        }
        Insert: {
          course_id: string
          id?: string
          memo?: string | null
          position: number
          spot_id: string
          stay_minutes?: number | null
        }
        Update: {
          course_id?: string
          id?: string
          memo?: string | null
          position?: number
          spot_id?: string
          stay_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "course_spots_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_spots_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          bus_distance_m: number
          cover_spot_id: string | null
          created_at: string
          creator_id: string | null
          description: string | null
          difficulty: string | null
          duration_minutes: number
          estimated_cost: number | null
          id: string
          name: string
          payload: Json
          published_at: string | null
          source_key: string | null
          spot_count: number
          status: string
          taxi_distance_m: number
          total_distance_m: number
          updated_at: string
          version: number
          visibility: string
          walking_distance_m: number
          walking_level: string | null
        }
        Insert: {
          bus_distance_m?: number
          cover_spot_id?: string | null
          created_at?: string
          creator_id?: string | null
          description?: string | null
          difficulty?: string | null
          duration_minutes?: number
          estimated_cost?: number | null
          id?: string
          name: string
          payload?: Json
          published_at?: string | null
          source_key?: string | null
          spot_count?: number
          status?: string
          taxi_distance_m?: number
          total_distance_m?: number
          updated_at?: string
          version?: number
          visibility?: string
          walking_distance_m?: number
          walking_level?: string | null
        }
        Update: {
          bus_distance_m?: number
          cover_spot_id?: string | null
          created_at?: string
          creator_id?: string | null
          description?: string | null
          difficulty?: string | null
          duration_minutes?: number
          estimated_cost?: number | null
          id?: string
          name?: string
          payload?: Json
          published_at?: string | null
          source_key?: string | null
          spot_count?: number
          status?: string
          taxi_distance_m?: number
          total_distance_m?: number
          updated_at?: string
          version?: number
          visibility?: string
          walking_distance_m?: number
          walking_level?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "courses_cover_spot_id_fkey"
            columns: ["cover_spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exploration_location_samples: {
        Row: {
          accuracy_m: number
          batch_request_id: string
          expires_at: string
          heading_degrees: number | null
          id: number
          latitude: number
          longitude: number
          observed_at: string
          received_at: string
          sample_index: number
          session_id: string
          speed_mps: number | null
        }
        Insert: {
          accuracy_m: number
          batch_request_id: string
          expires_at: string
          heading_degrees?: number | null
          id?: never
          latitude: number
          longitude: number
          observed_at: string
          received_at?: string
          sample_index: number
          session_id: string
          speed_mps?: number | null
        }
        Update: {
          accuracy_m?: number
          batch_request_id?: string
          expires_at?: string
          heading_degrees?: number | null
          id?: never
          latitude?: number
          longitude?: number
          observed_at?: string
          received_at?: string
          sample_index?: number
          session_id?: string
          speed_mps?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exploration_location_samples_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exploration_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exploration_requests: {
        Row: {
          action: string
          created_at: string
          request_id: string
          response: Json
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          request_id: string
          response: Json
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          request_id?: string
          response?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exploration_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exploration_sessions: {
        Row: {
          course_id: string | null
          created_request_id: string
          expires_at: string
          id: string
          started_at: string
          status: string
          stopped_at: string | null
          tracking_consent_at: string
          user_id: string
        }
        Insert: {
          course_id?: string | null
          created_request_id: string
          expires_at?: string
          id?: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          tracking_consent_at?: string
          user_id: string
        }
        Update: {
          course_id?: string | null
          created_request_id?: string
          expires_at?: string
          id?: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          tracking_consent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exploration_sessions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exploration_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          experience_point: number
          id: string
          last_login_at: string | null
          level: number
          nickname: string
          onboarding_completed: boolean
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          experience_point?: number
          id: string
          last_login_at?: string | null
          level?: number
          nickname: string
          onboarding_completed?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          experience_point?: number
          id?: string
          last_login_at?: string | null
          level?: number
          nickname?: string
          onboarding_completed?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          admin_note: string | null
          assigned_admin_id: string | null
          category: string
          content: string
          created_at: string
          id: string
          reporter_id: string | null
          resolved_at: string | null
          status: string
          target_course_id: string | null
          target_name_snapshot: string | null
          target_spot_id: string | null
          target_user_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          assigned_admin_id?: string | null
          category: string
          content: string
          created_at?: string
          id?: string
          reporter_id?: string | null
          resolved_at?: string | null
          status?: string
          target_course_id?: string | null
          target_name_snapshot?: string | null
          target_spot_id?: string | null
          target_user_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          assigned_admin_id?: string | null
          category?: string
          content?: string
          created_at?: string
          id?: string
          reporter_id?: string | null
          resolved_at?: string | null
          status?: string
          target_course_id?: string | null
          target_name_snapshot?: string | null
          target_spot_id?: string | null
          target_user_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_assigned_admin_id_fkey"
            columns: ["assigned_admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_course_id_fkey"
            columns: ["target_course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_spot_id_fkey"
            columns: ["target_spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_courses: {
        Row: {
          course_key: string
          created_at: string
          id: string
          payload: Json
          user_id: string
        }
        Insert: {
          course_key: string
          created_at?: string
          id?: string
          payload?: Json
          user_id?: string
        }
        Update: {
          course_key?: string
          created_at?: string
          id?: string
          payload?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_courses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_posts: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          id: string
          is_pinned: boolean
          published_at: string | null
          status: string
          title: string
          type: string
          updated_at: string
          version: string | null
        }
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_pinned?: boolean
          published_at?: string | null
          status?: string
          title: string
          type: string
          updated_at?: string
          version?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_pinned?: boolean
          published_at?: string | null
          status?: string
          title?: string
          type?: string
          updated_at?: string
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spot_regions: {
        Row: {
          description: string | null
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          description?: string | null
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      spot_visit_candidates: {
        Row: {
          best_accuracy_m: number
          confidence: string
          confirmed_at: string | null
          created_at: string
          detection_type: string
          id: string
          nearest_distance_m: number
          observed_from: string
          observed_to: string
          session_id: string
          spot_id: string
          status: string
          worst_accuracy_m: number
        }
        Insert: {
          best_accuracy_m: number
          confidence: string
          confirmed_at?: string | null
          created_at?: string
          detection_type: string
          id?: string
          nearest_distance_m: number
          observed_from: string
          observed_to: string
          session_id: string
          spot_id: string
          status?: string
          worst_accuracy_m: number
        }
        Update: {
          best_accuracy_m?: number
          confidence?: string
          confirmed_at?: string | null
          created_at?: string
          detection_type?: string
          id?: string
          nearest_distance_m?: number
          observed_from?: string
          observed_to?: string
          session_id?: string
          spot_id?: string
          status?: string
          worst_accuracy_m?: number
        }
        Relationships: [
          {
            foreignKeyName: "spot_visit_candidates_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exploration_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spot_visit_candidates_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      spots: {
        Row: {
          access_description: string | null
          accessibility_grade: string | null
          address: string | null
          category: string | null
          client_spot_id: string | null
          created_at: string
          ddubeok_score: number | null
          description: string | null
          district: string | null
          external_content_type: string | null
          external_id: string
          id: string
          image_url: string | null
          is_active: boolean
          latitude: number | null
          local_description: string | null
          local_tip: string | null
          longitude: number | null
          name: string
          provider: string
          region_id: string | null
          source_api: string | null
          spot_role: string
          subcategory: string | null
          tags: string[]
          thumbnail_url: string | null
          updated_at: string
          verification_latitude: number | null
          verification_longitude: number | null
          visit_eligible: boolean
          visit_radius_m: number | null
        }
        Insert: {
          access_description?: string | null
          accessibility_grade?: string | null
          address?: string | null
          category?: string | null
          client_spot_id?: string | null
          created_at?: string
          ddubeok_score?: number | null
          description?: string | null
          district?: string | null
          external_content_type?: string | null
          external_id: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          latitude?: number | null
          local_description?: string | null
          local_tip?: string | null
          longitude?: number | null
          name: string
          provider?: string
          region_id?: string | null
          source_api?: string | null
          spot_role?: string
          subcategory?: string | null
          tags?: string[]
          thumbnail_url?: string | null
          updated_at?: string
          verification_latitude?: number | null
          verification_longitude?: number | null
          visit_eligible?: boolean
          visit_radius_m?: number | null
        }
        Update: {
          access_description?: string | null
          accessibility_grade?: string | null
          address?: string | null
          category?: string | null
          client_spot_id?: string | null
          created_at?: string
          ddubeok_score?: number | null
          description?: string | null
          district?: string | null
          external_content_type?: string | null
          external_id?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          latitude?: number | null
          local_description?: string | null
          local_tip?: string | null
          longitude?: number | null
          name?: string
          provider?: string
          region_id?: string | null
          source_api?: string | null
          spot_role?: string
          subcategory?: string | null
          tags?: string[]
          thumbnail_url?: string | null
          updated_at?: string
          verification_latitude?: number | null
          verification_longitude?: number | null
          visit_eligible?: boolean
          visit_radius_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "spots_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "spot_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_course_completions: {
        Row: {
          bus_distance_m: number
          completed_at: string
          course_id: string | null
          course_version: number | null
          duration_minutes: number
          earned_xp: number
          id: string
          snapshot: Json | null
          spot_count: number
          taxi_distance_m: number
          total_distance_m: number
          user_id: string
          walking_distance_m: number
        }
        Insert: {
          bus_distance_m?: number
          completed_at?: string
          course_id?: string | null
          course_version?: number | null
          duration_minutes?: number
          earned_xp?: number
          id?: string
          snapshot?: Json | null
          spot_count?: number
          taxi_distance_m?: number
          total_distance_m?: number
          user_id: string
          walking_distance_m?: number
        }
        Update: {
          bus_distance_m?: number
          completed_at?: string
          course_id?: string | null
          course_version?: number | null
          duration_minutes?: number
          earned_xp?: number
          id?: string
          snapshot?: Json | null
          spot_count?: number
          taxi_distance_m?: number
          total_distance_m?: number
          user_id?: string
          walking_distance_m?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_course_completions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_course_completions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_spot_visits: {
        Row: {
          confirmation_request_id: string | null
          earned_xp: number
          exploration_session_id: string | null
          first_visited_at: string
          gps_accuracy_m: number | null
          id: string
          last_visited_at: string
          nearest_distance_m: number | null
          spot_id: string
          user_id: string
          verification_method: string | null
          visit_count: number
        }
        Insert: {
          confirmation_request_id?: string | null
          earned_xp?: number
          exploration_session_id?: string | null
          first_visited_at?: string
          gps_accuracy_m?: number | null
          id?: string
          last_visited_at?: string
          nearest_distance_m?: number | null
          spot_id: string
          user_id: string
          verification_method?: string | null
          visit_count?: number
        }
        Update: {
          confirmation_request_id?: string | null
          earned_xp?: number
          exploration_session_id?: string | null
          first_visited_at?: string
          gps_accuracy_m?: number | null
          id?: string
          last_visited_at?: string
          nearest_distance_m?: number | null
          spot_id?: string
          user_id?: string
          verification_method?: string | null
          visit_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_spot_visits_exploration_session_id_fkey"
            columns: ["exploration_session_id"]
            isOneToOne: false
            referencedRelation: "exploration_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_spot_visits_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_spot_visits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_travel_preferences: {
        Row: {
          budget_mode: string | null
          budget_preference: number | null
          created_at: string
          preferred_moods: string[]
          taxi_preference: string | null
          travel_time_preference: number | null
          updated_at: string
          user_id: string
          walk_speed: string
          walking_preference: string | null
        }
        Insert: {
          budget_mode?: string | null
          budget_preference?: number | null
          created_at?: string
          preferred_moods?: string[]
          taxi_preference?: string | null
          travel_time_preference?: number | null
          updated_at?: string
          user_id: string
          walk_speed?: string
          walking_preference?: string | null
        }
        Update: {
          budget_mode?: string | null
          budget_preference?: number | null
          created_at?: string
          preferred_moods?: string[]
          taxi_preference?: string | null
          travel_time_preference?: number | null
          updated_at?: string
          user_id?: string
          walk_speed?: string
          walking_preference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_travel_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_xp_history: {
        Row: {
          amount: number
          course_id: string | null
          created_at: string
          event_key: string | null
          id: string
          metadata: Json
          reason: string
          request_id: string | null
          spot_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          course_id?: string | null
          created_at?: string
          event_key?: string | null
          id?: string
          metadata?: Json
          reason: string
          request_id?: string | null
          spot_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          course_id?: string | null
          created_at?: string
          event_key?: string | null
          id?: string
          metadata?: Json
          reason?: string
          request_id?: string | null
          spot_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_xp_history_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_xp_history_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_xp_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      append_exploration_samples: {
        Args: { p_request_id: string; p_samples: Json; p_session_id: string }
        Returns: Json
      }
      cleanup_expired_exploration_data: { Args: never; Returns: number }
      confirm_spot_visits: {
        Args: {
          p_request_id: string
          p_selected_spot_ids: string[]
          p_session_id: string
        }
        Returns: Json
      }
      course_like_counts: {
        Args: { course_ids: string[] }
        Returns: {
          course_id: string
          like_count: number
        }[]
      }
      delete_my_saved_course_and_publication: {
        Args: { p_course_key: string }
        Returns: undefined
      }
      delete_my_saved_course_and_publication_for_user: {
        Args: { p_course_key: string; p_expected_user_id: string }
        Returns: undefined
      }
      get_exploration_candidates: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_exploration_summary: { Args: never; Returns: Json }
      has_role: { Args: { target_role: string }; Returns: boolean }
      is_staff: { Args: never; Returns: boolean }
      save_my_travel_preferences: {
        Args: {
          p_budget_mode: string
          p_expected_user_id: string
          p_preferred_moods: string[]
          p_taxi_preference: string
          p_travel_time_preference: number
          p_walk_speed: string
          p_walking_preference: string
        }
        Returns: Json
      }
      set_my_nickname: {
        Args: { p_expected_user_id: string; p_nickname: string }
        Returns: Json
      }
      spot_discovery_level: { Args: { total_xp: number }; Returns: number }
      spot_distance_m: {
        Args: {
          latitude_a: number
          latitude_b: number
          longitude_a: number
          longitude_b: number
        }
        Returns: number
      }
      spot_segment_distance_m: {
        Args: {
          end_latitude: number
          end_longitude: number
          spot_latitude: number
          spot_longitude: number
          start_latitude: number
          start_longitude: number
        }
        Returns: number
      }
      start_exploration_session: {
        Args: { p_course_id?: string; p_request_id: string }
        Returns: Json
      }
      stop_exploration_session: {
        Args: { p_request_id: string; p_session_id: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
