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
      spots: {
        Row: {
          access_description: string | null
          accessibility_grade: string | null
          address: string | null
          category: string | null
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
        }
        Insert: {
          access_description?: string | null
          accessibility_grade?: string | null
          address?: string | null
          category?: string | null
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
        }
        Update: {
          access_description?: string | null
          accessibility_grade?: string | null
          address?: string | null
          category?: string | null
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
          first_visited_at: string
          id: string
          last_visited_at: string
          spot_id: string
          user_id: string
          visit_count: number
        }
        Insert: {
          first_visited_at?: string
          id?: string
          last_visited_at?: string
          spot_id: string
          user_id: string
          visit_count?: number
        }
        Update: {
          first_visited_at?: string
          id?: string
          last_visited_at?: string
          spot_id?: string
          user_id?: string
          visit_count?: number
        }
        Relationships: [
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
          walking_preference: string | null
          walk_speed: string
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
          walking_preference?: string | null
          walk_speed?: string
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
          walking_preference?: string | null
          walk_speed?: string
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
          id: string
          reason: string
          spot_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          course_id?: string | null
          created_at?: string
          id?: string
          reason: string
          spot_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          course_id?: string | null
          created_at?: string
          id?: string
          reason?: string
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
      course_like_counts: {
        Args: { course_ids: string[] }
        Returns: {
          course_id: string
          like_count: number
        }[]
      }
      has_role: { Args: { target_role: string }; Returns: boolean }
      is_staff: { Args: never; Returns: boolean }
      save_my_travel_preferences: {
        Args: {
          p_expected_user_id: string
          p_walking_preference: string
          p_taxi_preference: string
          p_budget_mode: string
          p_walk_speed: string
          p_travel_time_preference: number
          p_preferred_moods: string[]
        }
        Returns: Json
      }
      set_my_nickname: { Args: { p_expected_user_id: string; p_nickname: string }; Returns: Json }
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
