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
      site_requests: {
        Row: { created_at: string; decided_at: string | null; id: string; kind: string; name: string; note: string | null; runs_it: boolean; site_id: string | null; state: string; thumb: string | null; user_id: string }
        Insert: { created_at?: string; decided_at?: string | null; id: string; kind?: string; name: string; note?: string | null; runs_it?: boolean; site_id?: string | null; state?: string; thumb?: string | null; user_id: string }
        Update: { created_at?: string; decided_at?: string | null; id?: string; kind?: string; name?: string; note?: string | null; runs_it?: boolean; site_id?: string | null; state?: string; thumb?: string | null; user_id?: string }
        Relationships: []
      }
      site_request_photos: {
        Row: { issue: string | null; path: string; position: number; request_id: string }
        Insert: { issue?: string | null; path: string; position: number; request_id: string }
        Update: { issue?: string | null; path?: string; position?: number; request_id?: string }
        Relationships: []
      }
      site_admins: {
        Row: { created_at: string; site_id: string; user_id: string }
        Insert: { created_at?: string; site_id: string; user_id: string }
        Update: { created_at?: string; site_id?: string; user_id?: string }
        Relationships: []
      }
      manage_requests: {
        Row: { created_at: string; decided_at: string | null; decided_by: string | null; id: string; seen_at: string | null; site_id: string; state: string; user_id: string }
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: 'manage_requests_user_id_fkey'; columns: ['user_id']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
          { foreignKeyName: 'manage_requests_site_id_fkey'; columns: ['site_id']; isOneToOne: false; referencedRelation: 'sites'; referencedColumns: ['id'] },
        ]
      }
      plan_requests: {
        Row: { created_at: string; plan: string; user_id: string }
        Insert: { created_at?: string; plan: string; user_id?: string }
        Update: { created_at?: string; plan?: string; user_id?: string }
        Relationships: []
      }
      subscriptions: {
        Row: { charge: boolean; plans: string[]; updated_at: string; user_id: string }
        Insert: { charge?: boolean; plans?: string[]; updated_at?: string; user_id: string }
        Update: { charge?: boolean; plans?: string[]; updated_at?: string; user_id?: string }
        Relationships: []
      }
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
          unranked: boolean | null
        }
        ComputedFields: "unranked"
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
      coach_clients: {
        Row: {
          client_id: string
          coach_id: string
          created_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          coach_id: string
          created_at?: string
          status?: string
        }
        Update: {
          client_id?: string
          coach_id?: string
          created_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_clients_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_logs: {
        Row: {
          sets_done: Json
          client_id: string
          created_at: string
          date: string
          exercise_id: string
          id: string
          note: string
          rpe: number | null
          session_exercise_id: string | null
          session_log_id: string | null
          value: number | null
        }
        ComputedFields: never
        Insert: {
          sets_done?: Json
          client_id?: string
          created_at?: string
          date: string
          exercise_id: string
          id?: string
          note?: string
          rpe?: number | null
          session_exercise_id?: string | null
          session_log_id?: string | null
          value?: number | null
        }
        Update: {
          sets_done?: Json
          client_id?: string
          created_at?: string
          date?: string
          exercise_id?: string
          id?: string
          note?: string
          rpe?: number | null
          session_exercise_id?: string | null
          session_log_id?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_logs_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_logs_session_exercise_id_fkey"
            columns: ["session_exercise_id"]
            isOneToOne: false
            referencedRelation: "session_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_logs_session_log_id_fkey"
            columns: ["session_log_id"]
            isOneToOne: false
            referencedRelation: "session_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          capacity: string | null
          category: string
          created_at: string
          description: string
          id: string
          evidence: string
          min_level: string | null
          is_test: boolean
          measure: string
          name: string
          owner_id: string | null
          photo_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          capacity?: string | null
          category: string
          created_at?: string
          description?: string
          id?: string
          evidence?: string
          min_level?: string | null
          is_test?: boolean
          measure: string
          name: string
          owner_id?: string | null
          photo_path?: string | null
          video_url?: string | null
        }
        Update: {
          capacity?: string | null
          category?: string
          created_at?: string
          description?: string
          id?: string
          evidence?: string
          min_level?: string | null
          is_test?: boolean
          measure?: string
          name?: string
          owner_id?: string | null
          photo_path?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      favorite_sites: {
        Row: {
          site_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          site_id: string
          user_id?: string
        }
        Update: {
          site_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorite_sites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
          ask_site_manager: boolean
          attempts_window_start: string | null
          failed_attempts: number
          id: number
          invite_code: string
          paid_accounts: boolean
          require_code: boolean
        }
        ComputedFields: never
        Insert: {
          ask_site_manager?: boolean
          attempts_window_start?: string | null
          failed_attempts?: number
          id?: number
          invite_code: string
          paid_accounts?: boolean
          require_code?: boolean
        }
        Update: {
          ask_site_manager?: boolean
          attempts_window_start?: string | null
          failed_attempts?: number
          id?: number
          invite_code?: string
          paid_accounts?: boolean
          require_code?: boolean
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
      message_reads: {
        Row: {
          client_id: string
          coach_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          coach_id: string
          read_at: string
          user_id?: string
        }
        Update: {
          client_id?: string
          coach_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reads_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          at_second: number | null
          attachments: NonNullable<Json>
          body: string
          client_id: string
          client_reaction: string | null
          coach_id: string
          coach_reaction: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          reply_to: string | null
          sender_id: string
          session_log_id: string | null
        }
        ComputedFields: never
        Insert: {
          at_second?: number | null
          attachments?: NonNullable<Json>
          body: string
          client_id: string
          client_reaction?: string | null
          coach_id: string
          coach_reaction?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          reply_to?: string | null
          sender_id?: string
          session_log_id?: string | null
        }
        Update: {
          at_second?: number | null
          attachments?: NonNullable<Json>
          body?: string
          client_id?: string
          client_reaction?: string | null
          coach_id?: string
          coach_reaction?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          reply_to?: string | null
          sender_id?: string
          session_log_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_fkey"
            columns: ["reply_to", "coach_id", "client_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id", "coach_id", "client_id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_session_log_id_fkey"
            columns: ["session_log_id"]
            isOneToOne: false
            referencedRelation: "session_logs"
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
      plan_blocks: {
        Row: {
          color: number | null
          custom_weeks: number[]
          goal: string
          id: string
          name: string
          plan_id: string
          position: number
          weeks: number
        }
        ComputedFields: never
        Insert: {
          color?: number | null
          custom_weeks?: number[]
          goal: string
          id?: string
          name: string
          plan_id: string
          position: number
          weeks: number
        }
        Update: {
          color?: number | null
          custom_weeks?: number[]
          goal?: string
          id?: string
          name?: string
          plan_id?: string
          position?: number
          weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "plan_blocks_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_sessions: {
        Row: {
          block_id: string
          id: string
          kind: string
          notes: string
          position: number
          title: string
          week: number | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          block_id: string
          id?: string
          kind: string
          notes?: string
          position?: number
          title: string
          week?: number | null
          weekday: number
        }
        Update: {
          block_id?: string
          id?: string
          kind?: string
          notes?: string
          position?: number
          title?: string
          week?: number | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "plan_sessions_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "plan_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          is_draft: boolean
          client_id: string | null
          created_at: string
          group_id: string | null
          id: string
          name: string
          notes: string
          owner_id: string
          parent_plan_id: string | null
          start_date: string
        }
        ComputedFields: never
        Insert: {
          is_draft?: boolean
          client_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          name: string
          notes?: string
          owner_id?: string
          parent_plan_id?: string | null
          start_date: string
        }
        Update: {
          is_draft?: boolean
          client_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          name?: string
          notes?: string
          owner_id?: string
          parent_plan_id?: string | null
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "plans_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plans_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "training_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plans_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plans_parent_plan_id_fkey"
            columns: ["parent_plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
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
          parent_id: string | null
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
          parent_id?: string | null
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
          parent_id?: string | null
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
          choose_plan: boolean
          created_at: string
          display_name: string
          first_name: string | null
          guides_seen: string[]
          hide_ranking: boolean
          id: string
          is_admin: boolean
          is_coach: boolean
          is_generic: boolean
          is_owner: boolean
          is_self_coached: boolean
          last_name: string | null
          must_change_password: boolean
          nickname: string | null
          climb_level: string | null
          training_consent_asked_at: string | null
          training_consent_at: string | null
        }
        ComputedFields: never
        Insert: {
          challenges?: NonNullable<Json>
          created_at?: string
          display_name: string
          first_name?: string | null
          guides_seen?: string[]
          hide_ranking?: boolean
          id: string
          is_admin?: boolean
          is_coach?: boolean
          is_generic?: boolean
          is_owner?: boolean
          is_self_coached?: boolean
          last_name?: string | null
          must_change_password?: boolean
          nickname?: string | null
          climb_level?: string | null
          training_consent_asked_at?: string | null
          training_consent_at?: string | null
        }
        Update: {
          challenges?: NonNullable<Json>
          created_at?: string
          display_name?: string
          first_name?: string | null
          guides_seen?: string[]
          hide_ranking?: boolean
          id?: string
          is_admin?: boolean
          is_coach?: boolean
          is_generic?: boolean
          is_owner?: boolean
          is_self_coached?: boolean
          last_name?: string | null
          must_change_password?: boolean
          nickname?: string | null
          climb_level?: string | null
          training_consent_asked_at?: string | null
          training_consent_at?: string | null
        }
        Relationships: []
      }
      session_exercises: {
        Row: {
          ce_max: number | null
          section: string
          sets_max: number | null
          reps_max: number | null
          exercise_id: string
          grade_max: number | null
          grade_min: number | null
          id: string
          load_kg: number | null
          load_pct: number | null
          load_step: number | null
          notes: string
          position: number
          problem_ids: string[]
          reps: number | null
          rest_s: number | null
          rpe_target: number | null
          session_id: string
          set_rest_s: number | null
          sets: number | null
          test_exercise_id: string | null
          work_s: number | null
        }
        ComputedFields: never
        Insert: {
          ce_max?: number | null
          section?: string
          sets_max?: number | null
          reps_max?: number | null
          exercise_id: string
          grade_max?: number | null
          grade_min?: number | null
          id?: string
          load_kg?: number | null
          load_pct?: number | null
          load_step?: number | null
          notes?: string
          position: number
          problem_ids?: string[]
          reps?: number | null
          rest_s?: number | null
          rpe_target?: number | null
          session_id: string
          set_rest_s?: number | null
          sets?: number | null
          test_exercise_id?: string | null
          work_s?: number | null
        }
        Update: {
          ce_max?: number | null
          section?: string
          sets_max?: number | null
          reps_max?: number | null
          exercise_id?: string
          grade_max?: number | null
          grade_min?: number | null
          id?: string
          load_kg?: number | null
          load_pct?: number | null
          load_step?: number | null
          notes?: string
          position?: number
          problem_ids?: string[]
          reps?: number | null
          rest_s?: number | null
          rpe_target?: number | null
          session_id?: string
          set_rest_s?: number | null
          sets?: number | null
          test_exercise_id?: string | null
          work_s?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "session_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_exercises_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "plan_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_exercises_test_exercise_id_fkey"
            columns: ["test_exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      session_logs: {
        Row: {
          client_id: string
          comment: string
          created_at: string
          date: string
          done: boolean
          id: string
          partial: boolean
          plan_id: string | null
          plan_session_id: string | null
          rpe: number | null
          scheduled_date: string | null
          week: number | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string
          comment?: string
          created_at?: string
          date: string
          done?: boolean
          id?: string
          partial?: boolean
          plan_id?: string | null
          plan_session_id?: string | null
          rpe?: number | null
          scheduled_date?: string | null
          week?: number | null
        }
        Update: {
          client_id?: string
          comment?: string
          created_at?: string
          date?: string
          done?: boolean
          id?: string
          partial?: boolean
          plan_id?: string | null
          plan_session_id?: string | null
          rpe?: number | null
          scheduled_date?: string | null
          week?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "session_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_logs_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_logs_plan_session_id_fkey"
            columns: ["plan_session_id"]
            isOneToOne: false
            referencedRelation: "plan_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      training_group_members: {
        Row: {
          client_id: string
          group_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          group_id: string
        }
        Update: {
          client_id?: string
          group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_group_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "training_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      training_groups: {
        Row: {
          coach_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          coach_id?: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_groups_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_groups: {
        Row: { created_at: string; id: string; name: string }
        ComputedFields: never
        Insert: { created_at?: string; id?: string; name: string }
        Update: { created_at?: string; id?: string; name?: string }
        Relationships: []
      }
      sites: {
        Row: {
          group_id: string | null
          id: string
          is_private: boolean
          kind: string
          lat: number | null
          lng: number | null
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          group_id?: string | null
          id?: string
          is_private: boolean
          kind: string
          lat?: number | null
          lng?: number | null
          name: string
          status?: string
        }
        Update: {
          group_id?: string | null
          id?: string
          is_private?: boolean
          kind?: string
          lat?: number | null
          lng?: number | null
          name?: string
          status?: string
        }
        Relationships: []
      }
      wall_access: {
        Row: { created_at: string; user_id: string; version_id: string }
        ComputedFields: never
        Insert: { created_at?: string; user_id: string; version_id: string }
        Update: { created_at?: string; user_id?: string; version_id?: string }
        Relationships: []
      }
      wall_codes: {
        Row: { code: string; version_id: string }
        ComputedFields: never
        Insert: { code: string; version_id: string }
        Update: { code?: string; version_id?: string }
        Relationships: []
      }
      wall_versions: {
        Row: {
          created_at: string
          ends_on: string | null
          id: string
          is_active: boolean
          is_private: boolean
          name: string
          published_at: string | null
          site_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          is_private?: boolean
          name: string
          published_at?: string | null
          site_id?: string
        }
        Update: {
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          is_private?: boolean
          name?: string
          published_at?: string | null
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_versions_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      code_tries_left: { Args: never; Returns: number }
      check_published_problem: { Args: { pid: string }; Returns: undefined }
      copy_plan: {
        Args: { p: string; start: string; to_client: string; to_group: string }
        Returns: string
      }
      create_generic_user: { Args: { name: string }; Returns: string }
      delete_my_account: { Args: never; Returns: undefined }
      delete_message: { Args: { m: string }; Returns: undefined }
      edit_message: {
        Args: { m: string; new_body: string }
        Returns: undefined
      }
      react_message: { Args: { emoji: string; m: string }; Returns: undefined }
      delete_problem: { Args: { p: string }; Returns: undefined }
      delete_user: { Args: { heir?: string; u: string }; Returns: undefined }
      delete_wall: { Args: { v: string }; Returns: string[] }
      end_coaching: { Args: { other: string }; Returns: undefined }
      invite_client: { Args: { client: string }; Returns: undefined }
      join_group: {
        Args: { code: string; name: string }
        Returns: {
          challenges: NonNullable<Json>
          created_at: string
          display_name: string
          first_name: string | null
          guides_seen: string[]
          hide_ranking: boolean
          id: string
          is_admin: boolean
          is_coach: boolean
          is_generic: boolean
          is_owner: boolean
          is_self_coached: boolean
          last_name: string | null
          must_change_password: boolean
          nickname: string | null
          climb_level: string | null
          training_consent_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      redeem_wall_code: { Args: { code: string }; Returns: Json }
      rotate_wall_code: { Args: { v: string }; Returns: string }
      request_site: { Args: { id: string; name: string; kind: string; lat: number; lng: number; photos: string[]; runs_it?: boolean; thumb?: string }; Returns: string }
      replace_request_photo: { Args: { r: string; old: string; new: string }; Returns: undefined }
      withdraw_site_request: { Args: { r: string }; Returns: string[] }
      approve_site_request: { Args: { managers?: string[]; r: string; with_plan?: string[] }; Returns: undefined }
      change_site_admins: { Args: { added: string[]; removed: string[]; s: string; with_plan?: string[] }; Returns: undefined }
      paid_accounts: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_paid_accounts: { Args: { value: boolean }; Returns: undefined }
      ask_request_photos: { Args: { r: string; issues: Json; note?: string }; Returns: undefined }
      reject_site_request: { Args: { r: string; note: string }; Returns: string[] }
      create_app_invite: { Args: { site?: string }; Returns: string }
      invite_sites: { Args: never; Returns: { id: string; name: string }[] }
      app_invite_info: { Args: { token: string }; Returns: Json }
      accept_app_invite: { Args: { token: string; name: string; code?: string }; Returns: Json }
      choose_plan: { Args: { plan: string | null; site?: string }; Returns: undefined }
      request_site_management: { Args: { s: string }; Returns: string }
      withdraw_manage_request: { Args: { r: string }; Returns: undefined }
      answer_manage_request: { Args: { r: string; accept: boolean }; Returns: undefined }
      seen_manage_request: { Args: { r: string }; Returns: undefined }
      managed_site_ids: { Args: never; Returns: string[] }
      create_site_invite: { Args: { s: string; with_plan: boolean }; Returns: string }
      accept_site_invite: { Args: { token: string; name?: string; code?: string }; Returns: Json }
      remove_site_admin: { Args: { s: string; u: string }; Returns: undefined }
      rename_site: { Args: { s: string; name: string }; Returns: undefined }
      site_people: { Args: { s: string }; Returns: { user_id: string; name: string; walls: string[]; since: string }[] }
      left_behind_files: { Args: never; Returns: { bucket: string; path: string }[] }
      remove_from_site: { Args: { s: string; u: string }; Returns: undefined }
      guest_locked_sites: { Args: never; Returns: { id: string; kind: string; lat: number; lng: number; name: string }[] }
      guest_site_photos: { Args: never; Returns: { image_path: string; site: string }[] }
      guest_site_wall: { Args: { site: string }; Returns: Json }
      open_account: {
        Args: { name: string }
        Returns: { id: string }
        SetofOptions: { from: '*'; to: 'profiles'; isOneToOne: true; isSetofReturn: false }
      }
      publish_version: { Args: { keep?: boolean; v: string }; Returns: undefined }
      reset_password: {
        Args: { new_password: string; u: string }
        Returns: undefined
      }
      respond_invite: {
        Args: { accept: boolean; coach: string }
        Returns: undefined
      }
      ask_site_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_ask_site_manager: { Args: { value: boolean }; Returns: undefined }
      code_required: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_code_required: { Args: { value: boolean }; Returns: undefined }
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
      set_problem_parent: { Args: { new_parent: string; p: string }; Returns: undefined }
      set_admin: { Args: { u: string; value: boolean }; Returns: undefined }
      client_levels: { Args: never; Returns: { climb_level: string; id: string }[] }
      my_profile: {
        Args: never
        Returns: {
          challenges: NonNullable<Json>
          choose_plan: boolean
          created_at: string
          display_name: string
          first_name: string | null
          guides_seen: string[]
          hide_ranking: boolean
          id: string
          is_admin: boolean
          is_coach: boolean
          is_generic: boolean
          is_owner: boolean
          is_self_coached: boolean
          last_name: string | null
          must_change_password: boolean
          nickname: string | null
          climb_level: string | null
          training_consent_asked_at: string | null
          training_consent_at: string | null
        }[]
      }
      nickname_free: { Args: { nick: string }; Returns: boolean }
      set_charge: { Args: { u: string; value: boolean }; Returns: undefined }
      set_subscription: {
        Args: { new_plans: string[]; u: string }
        Returns: undefined
      }
      set_training_roles: {
        Args: { coach: boolean; self_coached: boolean; u: string }
        Returns: undefined
      }
      set_version_active: {
        Args: { active: boolean; keep?: boolean; v: string }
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
