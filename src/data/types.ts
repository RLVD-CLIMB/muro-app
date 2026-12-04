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
    PostgrestVersion: "17.1"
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
      ascents: {
        Row: {
          attempts: number | null
          climbed_on: string
          created_at: string
          grade: number
          id: string
          note: string
          problem_id: string
          stars: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          climbed_on?: string
          created_at?: string
          grade: number
          id?: string
          note?: string
          problem_id: string
          stars: number
          user_id?: string
        }
        Update: {
          attempts?: number | null
          climbed_on?: string
          created_at?: string
          grade?: number
          id?: string
          note?: string
          problem_id?: string
          stars?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ascents_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ascents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      badge_defs: {
        Row: {
          created_at: string
          grade: number | null
          icon: string
          id: string
          kind: string
          name: string
          target: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grade?: number | null
          icon: string
          id?: string
          kind: string
          name: string
          target: number
        }
        Update: {
          created_at?: string
          grade?: number | null
          icon?: string
          id?: string
          kind?: string
          name?: string
          target?: number
        }
        Relationships: []
      }
      folder_problems: {
        Row: {
          added_at: string
          folder_id: string
          problem_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          folder_id: string
          problem_id: string
        }
        Update: {
          added_at?: string
          folder_id?: string
          problem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "folder_problems_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "folder_problems_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
        ]
      }
      folders: {
        Row: {
          created_at: string
          id: string
          is_favorites: boolean
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_favorites?: boolean
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_favorites?: boolean
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "folders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grade_points: {
        Row: {
          grade: number
          points: number
        }
        ComputedFields: never
        Insert: {
          grade: number
          points: number
        }
        Update: {
          grade?: number
          points?: number
        }
        Relationships: []
      }
      group_settings: {
        Row: {
          attempts_window_start: string | null
          failed_attempts: number
          id: number
          invite_code: string
        }
        ComputedFields: never
        Insert: {
          attempts_window_start?: string | null
          failed_attempts?: number
          id?: number
          invite_code: string
        }
        Update: {
          attempts_window_start?: string | null
          failed_attempts?: number
          id?: number
          invite_code?: string
        }
        Relationships: []
      }
      holds: {
        Row: {
          id: string
          kind: string
          panel_id: string
          shape: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind?: string
          panel_id: string
          shape: NonNullable<Json>
        }
        Update: {
          id?: string
          kind?: string
          panel_id?: string
          shape?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "holds_panel_id_fkey"
            columns: ["panel_id"]
            isOneToOne: false
            referencedRelation: "panels"
            referencedColumns: ["id"]
          },
        ]
      }
      panel_detections: {
        Row: {
          candidates: NonNullable<Json>
          created_at: string
          input_size: number
          panel_id: string
          provider: string
          shapes: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          candidates?: NonNullable<Json>
          created_at?: string
          input_size: number
          panel_id: string
          provider: string
          shapes: NonNullable<Json>
        }
        Update: {
          candidates?: NonNullable<Json>
          created_at?: string
          input_size?: number
          panel_id?: string
          provider?: string
          shapes?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "panel_detections_panel_id_fkey"
            columns: ["panel_id"]
            isOneToOne: true
            referencedRelation: "panels"
            referencedColumns: ["id"]
          },
        ]
      }
      panels: {
        Row: {
          angle_deg: number
          grid_cols: number
          grid_rows: number
          height_px: number
          id: string
          image_path: string
          joint: Json | null
          name: string
          offset_x: number
          offset_y: number
          outline: NonNullable<Json>
          position: number
          px_per_step: number
          version_id: string
          width_px: number
        }
        ComputedFields: never
        Insert: {
          angle_deg?: number
          grid_cols: number
          grid_rows: number
          height_px: number
          id?: string
          image_path: string
          joint?: Json | null
          name: string
          offset_x?: number
          offset_y?: number
          outline: NonNullable<Json>
          position: number
          px_per_step: number
          version_id: string
          width_px: number
        }
        Update: {
          angle_deg?: number
          grid_cols?: number
          grid_rows?: number
          height_px?: number
          id?: string
          image_path?: string
          joint?: Json | null
          name?: string
          offset_x?: number
          offset_y?: number
          outline?: NonNullable<Json>
          position?: number
          px_per_step?: number
          version_id?: string
          width_px?: number
        }
        Relationships: [
          {
            foreignKeyName: "panels_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "wall_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      problem_holds: {
        Row: {
          hold_id: string
          problem_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          hold_id: string
          problem_id: string
          role: string
        }
        Update: {
          hold_id?: string
          problem_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "problem_holds_hold_id_fkey"
            columns: ["hold_id"]
            isOneToOne: false
            referencedRelation: "holds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "problem_holds_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
        ]
      }
      problems: {
        Row: {
          avg_stars: number | null
          consensus_grade: number | null
          created_at: string
          description: string
          feet_rule: string
          id: string
          is_draft: boolean
          name: string
          no_sharing: boolean
          repeats: number
          setter_grade: number
          setter_id: string
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          avg_stars?: number | null
          consensus_grade?: number | null
          created_at?: string
          description?: string
          feet_rule?: string
          id?: string
          is_draft?: boolean
          name: string
          no_sharing?: boolean
          repeats?: number
          setter_grade: number
          setter_id?: string
          updated_at?: string
          version_id: string
        }
        Update: {
          avg_stars?: number | null
          consensus_grade?: number | null
          created_at?: string
          description?: string
          feet_rule?: string
          id?: string
          is_draft?: boolean
          name?: string
          no_sharing?: boolean
          repeats?: number
          setter_grade?: number
          setter_id?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "problems_setter_id_fkey"
            columns: ["setter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "problems_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "wall_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          challenges: NonNullable<Json>
          created_at: string
          display_name: string
          first_name: string | null
          hide_ranking: boolean
          id: string
          is_admin: boolean
          is_coach: boolean
          is_self_coached: boolean
          is_generic: boolean
          is_owner: boolean
          last_name: string | null
          must_change_password: boolean
          nickname: string | null
          training_consent_at: string | null
        }
        ComputedFields: never
        Insert: {
          challenges?: NonNullable<Json>
          created_at?: string
          display_name: string
          first_name?: string | null
          hide_ranking?: boolean
          id: string
          is_admin?: boolean
          is_coach?: boolean
          is_self_coached?: boolean
          is_generic?: boolean
          is_owner?: boolean
          last_name?: string | null
          must_change_password?: boolean
          nickname?: string | null
          training_consent_at?: string | null
        }
        Update: {
          challenges?: NonNullable<Json>
          created_at?: string
          display_name?: string
          first_name?: string | null
          hide_ranking?: boolean
          id?: string
          is_admin?: boolean
          is_coach?: boolean
          is_self_coached?: boolean
          is_generic?: boolean
          is_owner?: boolean
          last_name?: string | null
          must_change_password?: boolean
          nickname?: string | null
          training_consent_at?: string | null
        }
        Relationships: []
      }
      wall_versions: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          published_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          published_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          published_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_published_problem: { Args: { pid: string }; Returns: undefined }
      create_generic_user: { Args: { name: string }; Returns: string }
      delete_problem: { Args: { p: string }; Returns: undefined }
      delete_user: { Args: { heir?: string; u: string }; Returns: undefined }
      delete_wall: { Args: { v: string }; Returns: string[] }
      join_group: {
        Args: { code: string; name: string }
        Returns: {
          challenges: NonNullable<Json>
          created_at: string
          display_name: string
          first_name: string | null
          hide_ranking: boolean
          id: string
          is_admin: boolean
          is_generic: boolean
          is_owner: boolean
          last_name: string | null
          must_change_password: boolean
          nickname: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      publish_version: { Args: { v: string }; Returns: undefined }
      reset_password: {
        Args: { new_password: string; u: string }
        Returns: undefined
      }
      rotate_invite_code: { Args: Record<PropertyKey, never>; Returns: string }
      save_problem: {
        Args: {
          p_description: string
          p_draft?: boolean
          p_feet_rule: string
          p_holds: Json
          p_id: string
          p_name: string
          p_no_sharing?: boolean
          p_setter_grade: number
        }
        Returns: string
      }
      set_admin: { Args: { u: string; value: boolean }; Returns: undefined }
      set_training_roles: { Args: { u: string; coach: boolean; self_coached: boolean }; Returns: undefined }
      set_version_active: {
        Args: { active: boolean; v: string }
        Returns: undefined
      }
      wall_deletion_summary: { Args: { v: string }; Returns: Json }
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
