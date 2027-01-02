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
  public: {
    Tables: {
      abandoned_cart_notifications: {
        Row: {
          cart_item_count: number
          cart_snapshot: Json
          cart_value_minor: number
          created_at: string
          email_sent_to: string
          id: number
          recovered_at: string | null
          recovered_order_id: string | null
          recovery_discount_code: string | null
          stage: string
          user_id: string
        }
        Insert: {
          cart_item_count: number
          cart_snapshot?: Json
          cart_value_minor: number
          created_at?: string
          email_sent_to: string
          id?: never
          recovered_at?: string | null
          recovered_order_id?: string | null
          recovery_discount_code?: string | null
          stage: string
          user_id: string
        }
        Update: {
          cart_item_count?: number
          cart_snapshot?: Json
          cart_value_minor?: number
          created_at?: string
          email_sent_to?: string
          id?: never
          recovered_at?: string | null
          recovered_order_id?: string | null
          recovery_discount_code?: string | null
          stage?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "abandoned_cart_notifications_recovered_order_id_fkey"
            columns: ["recovered_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          anonymous_id: string
          device_type: string | null
          event_name: string
          id: number
          locale: string | null
          metadata: Json
          occurred_at: string
          path: string
          product_id: number | null
          referrer_host: string | null
          session_id: string
          user_id: string | null
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        Insert: {
          anonymous_id: string
          device_type?: string | null
          event_name: string
          id?: never
          locale?: string | null
          metadata?: Json
          occurred_at?: string
          path: string
          product_id?: number | null
          referrer_host?: string | null
          session_id: string
          user_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          anonymous_id?: string
          device_type?: string | null
          event_name?: string
          id?: never
          locale?: string | null
          metadata?: Json
          occurred_at?: string
          path?: string
          product_id?: number | null
          referrer_host?: string | null
          session_id?: string
          user_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_items: {
        Row: {
          created_at: string
          id: number
          quantity: number
          updated_at: string
          user_id: string
          variant_id: number
        }
        Insert: {
          created_at?: string
          id?: never
          quantity?: number
          updated_at?: string
          user_id: string
          variant_id: number
        }
        Update: {
          created_at?: string
          id?: never
          quantity?: number
          updated_at?: string
          user_id?: string
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          id: number
          is_active: boolean
          parent_id: number | null
          position: number
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: never
          is_active?: boolean
          parent_id?: number | null
          position?: number
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          is_active?: boolean
          parent_id?: number | null
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      category_translations: {
        Row: {
          category_id: number
          description: string | null
          locale: string
          name: string
          seo_description: string | null
          seo_title: string | null
        }
        Insert: {
          category_id: number
          description?: string | null
          locale: string
          name: string
          seo_description?: string | null
          seo_title?: string | null
        }
        Update: {
          category_id?: number
          description?: string | null
          locale?: string
          name?: string
          seo_description?: string | null
          seo_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "category_translations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_otp_requests: {
        Row: {
          created_at: string
          id: number
          ip_hash: string | null
          phone: string
          provider_request_id: string | null
        }
        Insert: {
          created_at?: string
          id?: never
          ip_hash?: string | null
          phone: string
          provider_request_id?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          ip_hash?: string | null
          phone?: string
          provider_request_id?: string | null
        }
        Relationships: []
      }
      checkout_phone_verifications: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          phone: string
          token_hash: string
          verified_at: string
        }
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          phone: string
          token_hash: string
          verified_at?: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string
          token_hash?: string
          verified_at?: string
        }
        Relationships: []
      }
      store_reviews: {
        Row: {
          body: string | null
          created_at: string
          id: number
          image_path: string | null
          is_active: boolean
          rating: number | null
          reviewer_name: string
          video_path: string | null
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: never
          image_path?: string | null
          is_active?: boolean
          rating?: number | null
          reviewer_name?: string
          video_path?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: never
          image_path?: string | null
          is_active?: boolean
          rating?: number | null
          reviewer_name?: string
          video_path?: string | null
        }
        Relationships: []
      }
      cms_banners: {
        Row: {
          bg_color: string
          body_ar: string | null
          body_en: string | null
          created_at: string
          cta_text_ar: string | null
          cta_text_en: string | null
          cta_url: string | null
          ends_at: string | null
          id: number
          image_path: string | null
          is_active: boolean
          mobile_image_path: string | null
          show_popup: boolean
          overlay_opacity: number
          position: number
          secondary_cta_text_ar: string | null
          secondary_cta_text_en: string | null
          secondary_cta_url: string | null
          starts_at: string | null
          subtitle_ar: string | null
          subtitle_en: string | null
          text_color: string
          title_ar: string
          title_en: string
          type: string
          updated_at: string
        }
        Insert: {
          bg_color?: string
          body_ar?: string | null
          body_en?: string | null
          created_at?: string
          cta_text_ar?: string | null
          cta_text_en?: string | null
          cta_url?: string | null
          ends_at?: string | null
          id?: never
          image_path?: string | null
          is_active?: boolean
          mobile_image_path?: string | null
          show_popup?: boolean
          overlay_opacity?: number
          position?: number
          secondary_cta_text_ar?: string | null
          secondary_cta_text_en?: string | null
          secondary_cta_url?: string | null
          starts_at?: string | null
          subtitle_ar?: string | null
          subtitle_en?: string | null
          text_color?: string
          title_ar?: string
          title_en?: string
          type: string
          updated_at?: string
        }
        Update: {
          bg_color?: string
          body_ar?: string | null
          body_en?: string | null
          created_at?: string
          cta_text_ar?: string | null
          cta_text_en?: string | null
          cta_url?: string | null
          ends_at?: string | null
          id?: never
          image_path?: string | null
          is_active?: boolean
          mobile_image_path?: string | null
          show_popup?: boolean
          overlay_opacity?: number
          position?: number
          secondary_cta_text_ar?: string | null
          secondary_cta_text_en?: string | null
          secondary_cta_url?: string | null
          starts_at?: string | null
          subtitle_ar?: string | null
          subtitle_en?: string | null
          text_color?: string
          title_ar?: string
          title_en?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          apartment: string | null
          building: string | null
          city: string
          city_code: string
          created_at: string
          custom_label: string | null
          floor: string | null
          governorate_code: string
          id: number
          is_default: boolean
          label: string
          landmark: string | null
          phone: string
          recipient_name: string
          street_address: string
          updated_at: string
          user_id: string
        }
        Insert: {
          apartment?: string | null
          building?: string | null
          city: string
          city_code: string
          created_at?: string
          custom_label?: string | null
          floor?: string | null
          governorate_code: string
          id?: never
          is_default?: boolean
          label?: string
          landmark?: string | null
          phone: string
          recipient_name: string
          street_address: string
          updated_at?: string
          user_id: string
        }
        Update: {
          apartment?: string | null
          building?: string | null
          city?: string
          city_code?: string
          created_at?: string
          custom_label?: string | null
          floor?: string | null
          governorate_code?: string
          id?: never
          is_default?: boolean
          label?: string
          landmark?: string | null
          phone?: string
          recipient_name?: string
          street_address?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_addresses_governorate_code_fkey"
            columns: ["governorate_code"]
            isOneToOne: false
            referencedRelation: "shipping_governorates"
            referencedColumns: ["code"]
          },
        ]
      }
      discount_campaigns: {
        Row: {
          budget_minor: number | null
          channel: string
          created_at: string
          created_by: string | null
          description_ar: string | null
          description_en: string | null
          ends_on: string
          id: number
          is_active: boolean
          name_ar: string
          name_en: string
          starts_on: string
          updated_at: string
          utm_campaign: string | null
        }
        Insert: {
          budget_minor?: number | null
          channel?: string
          created_at?: string
          created_by?: string | null
          description_ar?: string | null
          description_en?: string | null
          ends_on: string
          id?: never
          is_active?: boolean
          name_ar: string
          name_en: string
          starts_on: string
          updated_at?: string
          utm_campaign?: string | null
        }
        Update: {
          budget_minor?: number | null
          channel?: string
          created_at?: string
          created_by?: string | null
          description_ar?: string | null
          description_en?: string | null
          ends_on?: string
          id?: never
          is_active?: boolean
          name_ar?: string
          name_en?: string
          starts_on?: string
          updated_at?: string
          utm_campaign?: string | null
        }
        Relationships: []
      }
      discount_codes: {
        Row: {
          campaign_id: number | null
          code: string
          created_at: string
          created_by: string | null
          discount_type: Database["public"]["Enums"]["discount_type"]
          ends_on: string | null
          id: number
          is_active: boolean
          maximum_discount_minor: number | null
          minimum_subtotal_minor: number
          per_customer_limit: number
          starts_on: string | null
          updated_at: string
          usage_limit: number | null
          value: number
        }
        Insert: {
          campaign_id?: number | null
          code: string
          created_at?: string
          created_by?: string | null
          discount_type: Database["public"]["Enums"]["discount_type"]
          ends_on?: string | null
          id?: never
          is_active?: boolean
          maximum_discount_minor?: number | null
          minimum_subtotal_minor?: number
          per_customer_limit?: number
          starts_on?: string | null
          updated_at?: string
          usage_limit?: number | null
          value: number
        }
        Update: {
          campaign_id?: number | null
          code?: string
          created_at?: string
          created_by?: string | null
          discount_type?: Database["public"]["Enums"]["discount_type"]
          ends_on?: string | null
          id?: never
          is_active?: boolean
          maximum_discount_minor?: number | null
          minimum_subtotal_minor?: number
          per_customer_limit?: number
          starts_on?: string | null
          updated_at?: string
          usage_limit?: number | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "discount_codes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "discount_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_redemptions: {
        Row: {
          campaign_id: number | null
          discount_code_id: number | null
          discount_minor: number
          id: number
          order_id: string
          redeemed_at: string
          subtotal_minor: number
          user_id: string | null
        }
        Insert: {
          campaign_id?: number | null
          discount_code_id: number
          discount_minor: number
          id?: never
          order_id: string
          redeemed_at?: string
          subtotal_minor: number
          user_id?: string | null
        }
        Update: {
          campaign_id?: number | null
          discount_code_id?: number
          discount_minor?: number
          id?: never
          order_id?: string
          redeemed_at?: string
          subtotal_minor?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "discount_redemptions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "discount_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_redemptions_discount_code_id_fkey"
            columns: ["discount_code_id"]
            isOneToOne: false
            referencedRelation: "discount_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory: {
        Row: {
          low_stock_threshold: number
          on_hand: number
          reserved: number
          updated_at: string
          variant_id: number
        }
        Insert: {
          low_stock_threshold?: number
          on_hand?: number
          reserved?: number
          updated_at?: string
          variant_id: number
        }
        Update: {
          low_stock_threshold?: number
          on_hand?: number
          reserved?: number
          updated_at?: string
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: true
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_alerts: {
        Row: {
          available_quantity: number
          first_detected_at: string
          id: number
          last_detected_at: string
          last_notified_at: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["inventory_alert_status"]
          threshold: number
          variant_id: number
        }
        Insert: {
          available_quantity: number
          first_detected_at?: string
          id?: never
          last_detected_at?: string
          last_notified_at?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["inventory_alert_status"]
          threshold: number
          variant_id: number
        }
        Update: {
          available_quantity?: number
          first_detected_at?: string
          id?: never
          last_detected_at?: string
          last_notified_at?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["inventory_alert_status"]
          threshold?: number
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventory_alerts_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          movement_type: Database["public"]["Enums"]["inventory_movement_type"]
          quantity_delta: number
          reason: string | null
          reference_id: string | null
          reference_type: string | null
          variant_id: number
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          movement_type: Database["public"]["Enums"]["inventory_movement_type"]
          quantity_delta: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          variant_id: number
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          movement_type?: Database["public"]["Enums"]["inventory_movement_type"]
          quantity_delta?: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          consented_at: string
          email: string
          id: number
          is_active: boolean
          locale: string
          source: string
          unsubscribed_at: string | null
        }
        Insert: {
          consented_at?: string
          email: string
          id?: never
          is_active?: boolean
          locale?: string
          source?: string
          unsubscribed_at?: string | null
        }
        Update: {
          consented_at?: string
          email?: string
          id?: never
          is_active?: boolean
          locale?: string
          source?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          cod_deposit_line_minor: number | null
          cod_deposit_unit_minor: number
          colour_ar: string | null
          colour_code: string | null
          colour_en: string | null
          created_at: string
          id: number
          image_url: string | null
          line_total_minor: number | null
          order_id: string
          product_id: number | null
          quantity: number
          size: string | null
          sku: string
          sleeve: string | null
          title_ar: string
          title_en: string
          unit_price_minor: number
          variant_id: number | null
          allocated: number
          made_quantity: number
        }
        Insert: {
          allocated?: number
          made_quantity?: number
          cod_deposit_line_minor?: number | null
          cod_deposit_unit_minor?: number
          colour_ar?: string | null
          colour_code?: string | null
          colour_en?: string | null
          created_at?: string
          id?: never
          image_url?: string | null
          line_total_minor?: number | null
          order_id: string
          product_id?: number | null
          quantity: number
          size?: string | null
          sku: string
          title_ar: string
          title_en: string
          unit_price_minor: number
          variant_id?: number | null
        }
        Update: {
          allocated?: number
          made_quantity?: number
          cod_deposit_line_minor?: number | null
          cod_deposit_unit_minor?: number
          colour_ar?: string | null
          colour_code?: string | null
          colour_en?: string | null
          created_at?: string
          id?: never
          image_url?: string | null
          line_total_minor?: number | null
          order_id?: string
          product_id?: number | null
          quantity?: number
          size?: string | null
          sku?: string
          title_ar?: string
          title_en?: string
          unit_price_minor?: number
          variant_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          note: string | null
          order_id: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          status: Database["public"]["Enums"]["order_status"]
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          order_id: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          order_id?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          apartment: string | null
          building: string | null
          cancelled_at: string | null
          city: string
          cod_balance_due_minor: number
          cod_deposit_method: string | null
          cod_deposit_minor: number
          cod_surcharge_minor: number
          courier: string | null
          created_at: string
          currency: string
          customer_name: string
          customer_notes: string | null
          delivered_at: string | null
          delivery_max_days: number | null
          delivery_min_days: number | null
          discount_campaign_id: number | null
          discount_campaign_name_ar: string | null
          discount_campaign_name_en: string | null
          discount_code: string | null
          discount_code_id: number | null
          discount_minor: number
          pay_full_discount_minor: number
          email: string | null
          floor: string | null
          governorate: string
          id: string
          landmark: string | null
          order_number: string
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          paymob_intention_id: string | null
          paymob_order_id: string | null
          paymob_transaction_id: string | null
          phone: string
          phone_verified_at: string
          reservation_expires_at: string | null
          shipment_number: string | null
          shipped_at: string | null
          shipping_base_minor: number
          shipping_city_code: string | null
          shipping_city_name_ar: string | null
          shipping_city_name_en: string | null
          shipping_discount_minor: number
          shipping_governorate_code: string | null
          shipping_governorate_name_ar: string | null
          shipping_governorate_name_en: string | null
          shipping_minor: number
          shipping_zone_code: string | null
          shipping_zone_id: number | null
          shipping_zone_name_ar: string | null
          shipping_zone_name_en: string | null
          status: Database["public"]["Enums"]["order_status"]
          street_address: string
          subtotal_minor: number
          total_minor: number
          tracking_token_hash: string
          tracking_url: string | null
          updated_at: string
          user_id: string | null
          pieces_to_make: number
          make_days_min: number | null
          make_days_max: number | null
        }
        Insert: {
          pieces_to_make?: number
          make_days_min?: number | null
          make_days_max?: number | null
          apartment?: string | null
          building?: string | null
          cancelled_at?: string | null
          city: string
          cod_balance_due_minor?: number
          cod_deposit_method?: string | null
          cod_deposit_minor?: number
          cod_surcharge_minor?: number
          courier?: string | null
          created_at?: string
          currency?: string
          customer_name: string
          customer_notes?: string | null
          delivered_at?: string | null
          delivery_max_days?: number | null
          delivery_min_days?: number | null
          discount_campaign_id?: number | null
          discount_campaign_name_ar?: string | null
          discount_campaign_name_en?: string | null
          discount_code?: string | null
          discount_code_id?: number | null
          discount_minor?: number
          email?: string | null
          floor?: string | null
          governorate: string
          id?: string
          landmark?: string | null
          order_number: string
          paid_at?: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          paymob_intention_id?: string | null
          paymob_order_id?: string | null
          paymob_transaction_id?: string | null
          phone: string
          phone_verified_at: string
          reservation_expires_at?: string | null
          shipment_number?: string | null
          shipped_at?: string | null
          shipping_base_minor?: number
          shipping_city_code?: string | null
          shipping_city_name_ar?: string | null
          shipping_city_name_en?: string | null
          shipping_discount_minor?: number
          shipping_governorate_code?: string | null
          shipping_governorate_name_ar?: string | null
          shipping_governorate_name_en?: string | null
          shipping_minor?: number
          shipping_zone_code?: string | null
          shipping_zone_id?: number | null
          shipping_zone_name_ar?: string | null
          shipping_zone_name_en?: string | null
          status: Database["public"]["Enums"]["order_status"]
          street_address: string
          subtotal_minor?: number
          total_minor?: number
          tracking_token_hash: string
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          pieces_to_make?: number
          make_days_min?: number | null
          make_days_max?: number | null
          apartment?: string | null
          building?: string | null
          cancelled_at?: string | null
          city?: string
          cod_balance_due_minor?: number
          cod_deposit_method?: string | null
          cod_deposit_minor?: number
          cod_surcharge_minor?: number
          courier?: string | null
          created_at?: string
          currency?: string
          customer_name?: string
          customer_notes?: string | null
          delivered_at?: string | null
          delivery_max_days?: number | null
          delivery_min_days?: number | null
          discount_campaign_id?: number | null
          discount_campaign_name_ar?: string | null
          discount_campaign_name_en?: string | null
          discount_code?: string | null
          discount_code_id?: number | null
          discount_minor?: number
          email?: string | null
          floor?: string | null
          governorate?: string
          id?: string
          landmark?: string | null
          order_number?: string
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          paymob_intention_id?: string | null
          paymob_order_id?: string | null
          paymob_transaction_id?: string | null
          phone?: string
          phone_verified_at?: string
          reservation_expires_at?: string | null
          shipment_number?: string | null
          shipped_at?: string | null
          shipping_base_minor?: number
          shipping_city_code?: string | null
          shipping_city_name_ar?: string | null
          shipping_city_name_en?: string | null
          shipping_discount_minor?: number
          shipping_governorate_code?: string | null
          shipping_governorate_name_ar?: string | null
          shipping_governorate_name_en?: string | null
          shipping_minor?: number
          shipping_zone_code?: string | null
          shipping_zone_id?: number | null
          shipping_zone_name_ar?: string | null
          shipping_zone_name_en?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          street_address?: string
          subtotal_minor?: number
          total_minor?: number
          tracking_token_hash?: string
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_discount_campaign_id_fkey"
            columns: ["discount_campaign_id"]
            isOneToOne: false
            referencedRelation: "discount_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_discount_code_id_fkey"
            columns: ["discount_code_id"]
            isOneToOne: false
            referencedRelation: "discount_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_shipping_zone_id_fkey"
            columns: ["shipping_zone_id"]
            isOneToOne: false
            referencedRelation: "shipping_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_proofs: {
        Row: {
          amount_minor: number
          created_at: string
          id: string
          order_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewer_id: string | null
          status: string
          storage_path: string
          submitted_by: string | null
        }
        Insert: {
          amount_minor?: number
          created_at?: string
          id?: string
          order_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          storage_path: string
          submitted_by?: string | null
        }
        Update: {
          amount_minor?: number
          created_at?: string
          id?: string
          order_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          storage_path?: string
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_proofs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_webhook_events: {
        Row: {
          amount_minor: number | null
          currency: string | null
          error_code: string | null
          external_order_id: string | null
          id: number
          integration_id: number | null
          order_id: string | null
          outcome: string
          payload_digest: string
          processed_at: string | null
          provider: string
          provider_event_id: string
          received_at: string
          transaction_id: string | null
        }
        Insert: {
          amount_minor?: number | null
          currency?: string | null
          error_code?: string | null
          external_order_id?: string | null
          id?: number
          integration_id?: number | null
          order_id?: string | null
          outcome?: string
          payload_digest: string
          processed_at?: string | null
          provider: string
          provider_event_id: string
          received_at?: string
          transaction_id?: string | null
        }
        Update: {
          amount_minor?: number | null
          currency?: string | null
          error_code?: string | null
          external_order_id?: string | null
          id?: number
          integration_id?: number | null
          order_id?: string | null
          outcome?: string
          payload_digest?: string
          processed_at?: string | null
          provider?: string
          provider_event_id?: string
          received_at?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_webhook_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_bundle_items: {
        Row: {
          bundle_id: number
          position: number
          product_id: number
          quantity: number
        }
        Insert: {
          bundle_id: number
          position?: number
          product_id: number
          quantity?: number
        }
        Update: {
          bundle_id?: number
          position?: number
          product_id?: number
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_bundle_items_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "product_bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_bundle_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_bundles: {
        Row: {
          created_at: string
          created_by: string | null
          description_ar: string
          description_en: string
          ends_at: string | null
          id: number
          position: number
          slug: string
          starts_at: string | null
          status: Database["public"]["Enums"]["bundle_status"]
          title_ar: string
          title_en: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description_ar?: string
          description_en?: string
          ends_at?: string | null
          id?: never
          position?: number
          slug: string
          starts_at?: string | null
          status?: Database["public"]["Enums"]["bundle_status"]
          title_ar: string
          title_en: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description_ar?: string
          description_en?: string
          ends_at?: string | null
          id?: never
          position?: number
          slug?: string
          starts_at?: string | null
          status?: Database["public"]["Enums"]["bundle_status"]
          title_ar?: string
          title_en?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      product_images: {
        Row: {
          alt_ar: string | null
          alt_en: string
          colour_code: string | null
          created_at: string
          height: number | null
          id: number
          position: number
          product_id: number
          storage_path: string
          width: number | null
        }
        Insert: {
          alt_ar?: string | null
          alt_en: string
          colour_code?: string | null
          created_at?: string
          height?: number | null
          id?: never
          position?: number
          product_id: number
          storage_path: string
          width?: number | null
        }
        Update: {
          alt_ar?: string | null
          alt_en?: string
          colour_code?: string | null
          created_at?: string
          height?: number | null
          id?: never
          position?: number
          product_id?: number
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_option_values: {
        Row: {
          code: string
          id: number
          label_ar: string
          label_en: string
          option_id: number
          position: number
          swatch_hex: string | null
        }
        Insert: {
          code: string
          id?: never
          label_ar: string
          label_en: string
          option_id: number
          position?: number
          swatch_hex?: string | null
        }
        Update: {
          code?: string
          id?: never
          label_ar?: string
          label_en?: string
          option_id?: number
          position?: number
          swatch_hex?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_option_values_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "product_options"
            referencedColumns: ["id"]
          },
        ]
      }
      product_options: {
        Row: {
          code: string
          id: number
          name_ar: string
          name_en: string
          position: number
          product_id: number
        }
        Insert: {
          code: string
          id?: never
          name_ar: string
          name_en: string
          position?: number
          product_id: number
        }
        Update: {
          code?: string
          id?: never
          name_ar?: string
          name_en?: string
          position?: number
          product_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_options_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_recommendations: {
        Row: {
          created_at: string
          created_by: string | null
          is_active: boolean
          kind: Database["public"]["Enums"]["product_relation_kind"]
          position: number
          product_id: number
          related_product_id: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          is_active?: boolean
          kind?: Database["public"]["Enums"]["product_relation_kind"]
          position?: number
          product_id: number
          related_product_id: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          is_active?: boolean
          kind?: Database["public"]["Enums"]["product_relation_kind"]
          position?: number
          product_id?: number
          related_product_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_recommendations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_recommendations_related_product_id_fkey"
            columns: ["related_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_review_history: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          from_status:
            | Database["public"]["Enums"]["product_review_status"]
            | null
          id: number
          moderation_note: string | null
          review_id: string
          to_status: Database["public"]["Enums"]["product_review_status"]
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          from_status?:
            | Database["public"]["Enums"]["product_review_status"]
            | null
          id?: never
          moderation_note?: string | null
          review_id: string
          to_status: Database["public"]["Enums"]["product_review_status"]
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          from_status?:
            | Database["public"]["Enums"]["product_review_status"]
            | null
          id?: never
          moderation_note?: string | null
          review_id?: string
          to_status?: Database["public"]["Enums"]["product_review_status"]
        }
        Relationships: [
          {
            foreignKeyName: "product_review_history_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "product_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          admin_response: string | null
          body: string
          created_at: string
          fit_feedback: string | null
          id: string
          is_featured: boolean
          is_verified_purchase: boolean
          order_item_id: number
          product_id: number
          published_at: string | null
          purchased_colour: string | null
          purchased_size: string | null
          rating: number
          responded_at: string | null
          responded_by: string | null
          reviewer_locale: string
          reviewer_name: string
          status: Database["public"]["Enums"]["product_review_status"]
          title: string | null
          updated_at: string
          user_id: string
          would_recommend: boolean
        }
        Insert: {
          admin_response?: string | null
          body: string
          created_at?: string
          fit_feedback?: string | null
          id?: string
          is_featured?: boolean
          is_verified_purchase?: boolean
          order_item_id: number
          product_id: number
          published_at?: string | null
          purchased_colour?: string | null
          purchased_size?: string | null
          rating: number
          responded_at?: string | null
          responded_by?: string | null
          reviewer_locale?: string
          reviewer_name: string
          status?: Database["public"]["Enums"]["product_review_status"]
          title?: string | null
          updated_at?: string
          user_id: string
          would_recommend?: boolean
        }
        Update: {
          admin_response?: string | null
          body?: string
          created_at?: string
          fit_feedback?: string | null
          id?: string
          is_featured?: boolean
          is_verified_purchase?: boolean
          order_item_id?: number
          product_id?: number
          published_at?: string | null
          purchased_colour?: string | null
          purchased_size?: string | null
          rating?: number
          responded_at?: string | null
          responded_by?: string | null
          reviewer_locale?: string
          reviewer_name?: string
          status?: Database["public"]["Enums"]["product_review_status"]
          title?: string | null
          updated_at?: string
          user_id?: string
          would_recommend?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_translations: {
        Row: {
          care_instructions: string | null
          description: string | null
          locale: string
          product_id: number
          search_document: unknown
          seo_description: string | null
          seo_title: string | null
          title: string
        }
        Insert: {
          care_instructions?: string | null
          description?: string | null
          locale: string
          product_id: number
          search_document?: unknown
          seo_description?: string | null
          seo_title?: string | null
          title: string
        }
        Update: {
          care_instructions?: string | null
          description?: string | null
          locale?: string
          product_id?: number
          search_document?: unknown
          seo_description?: string | null
          seo_title?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_translations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variant_values: {
        Row: {
          option_value_id: number
          variant_id: number
        }
        Insert: {
          option_value_id: number
          variant_id: number
        }
        Update: {
          option_value_id?: number
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variant_values_option_value_id_fkey"
            columns: ["option_value_id"]
            isOneToOne: false
            referencedRelation: "product_option_values"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variant_values_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          barcode: string | null
          compare_at_price_minor: number | null
          cost_minor: number | null
          created_at: string
          id: number
          is_active: boolean
          price_override_minor: number | null
          product_id: number
          sku: string
          updated_at: string
          weight_grams: number | null
        }
        Insert: {
          barcode?: string | null
          compare_at_price_minor?: number | null
          cost_minor?: number | null
          created_at?: string
          id?: never
          is_active?: boolean
          price_override_minor?: number | null
          product_id: number
          sku: string
          updated_at?: string
          weight_grams?: number | null
        }
        Update: {
          barcode?: string | null
          compare_at_price_minor?: number | null
          cost_minor?: number | null
          created_at?: string
          id?: never
          is_active?: boolean
          price_override_minor?: number | null
          product_id?: number
          sku?: string
          updated_at?: string
          weight_grams?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_settings: {
        Row: { id: boolean; made_to_order: boolean; make_days_min: number; make_days_max: number; updated_at: string; pay_full_enabled: boolean; pay_full_percent_bp: number; pay_full_starts_at: string | null; pay_full_ends_at: string | null; cod_without_deposit: boolean }
        Insert: { id?: boolean; made_to_order?: boolean; make_days_min?: number; make_days_max?: number; updated_at?: string }
        Update: { id?: boolean; made_to_order?: boolean; make_days_min?: number; make_days_max?: number; updated_at?: string }
        Relationships: []
      }
      returned_pieces: {
        Row: {
          id: number; source: string; order_id: string | null; sale_id: number | null; return_item_id: number | null
          variant_id: number | null; label_ar: string; label_en: string; quantity: number; was_delivered: boolean
          reason: string | null; verdict: string | null; problem: string | null; note: string | null; created_at: string
          inspected_on: string | null; inspected_by: string | null; fixed_on: string | null; fixed_by: string | null
        }
        Insert: { id?: never; source: string; order_id?: string | null; sale_id?: number | null; variant_id?: number | null; label_ar: string; label_en: string; quantity: number; was_delivered: boolean }
        Update: { reason?: string | null; note?: string | null }
        Relationships: []
      }
      product_costs: {
        Row: { product_id: number; cost_minor: number; updated_at: string }
        Insert: { product_id: number; cost_minor: number; updated_at?: string }
        Update: { product_id?: number; cost_minor?: number; updated_at?: string }
        Relationships: [
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          base_price_minor: number
          brand: string
          category_id: number | null
          cod_deposit_minor: number
          compare_at_price_minor: number | null
          cost_minor: number | null
          created_at: string
          created_by: string | null
          currency: string
          fit: string | null
          gender: string | null
          id: number
          material: string | null
          published_at: string | null
          scheduled_for: string | null
          slug: string
          status: Database["public"]["Enums"]["product_status"]
          updated_at: string
          updated_by: string | null
          vendor: string | null
        }
        Insert: {
          base_price_minor: number
          brand?: string
          category_id?: number | null
          cod_deposit_minor?: number
          compare_at_price_minor?: number | null
          cost_minor?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          fit?: string | null
          gender?: string | null
          id?: never
          material?: string | null
          published_at?: string | null
          scheduled_for?: string | null
          slug: string
          status?: Database["public"]["Enums"]["product_status"]
          updated_at?: string
          updated_by?: string | null
          vendor?: string | null
        }
        Update: {
          base_price_minor?: number
          brand?: string
          category_id?: number | null
          cod_deposit_minor?: number
          compare_at_price_minor?: number | null
          cost_minor?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          fit?: string | null
          gender?: string | null
          id?: never
          material?: string | null
          published_at?: string | null
          scheduled_for?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["product_status"]
          updated_at?: string
          updated_by?: string | null
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          cart_recovery_opt_out: boolean
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          marketing_consent: boolean
          phone: string | null
          preferred_locale: string
          updated_at: string
        }
        Insert: {
          cart_recovery_opt_out?: boolean
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          marketing_consent?: boolean
          phone?: string | null
          preferred_locale?: string
          updated_at?: string
        }
        Update: {
          cart_recovery_opt_out?: boolean
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          marketing_consent?: boolean
          phone?: string | null
          preferred_locale?: string
          updated_at?: string
        }
        Relationships: []
      }
      return_internal_notes: {
        Row: {
          actor_id: string
          created_at: string
          id: number
          note: string
          return_request_id: string
        }
        Insert: {
          actor_id: string
          created_at?: string
          id?: never
          note: string
          return_request_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: never
          note?: string
          return_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_internal_notes_return_request_id_fkey"
            columns: ["return_request_id"]
            isOneToOne: false
            referencedRelation: "return_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      return_request_items: {
        Row: {
          condition_note: string | null
          id: number
          order_item_id: number
          quantity: number
          received_quantity: number
          requested_colour: string | null
          requested_size: string | null
          restocked_quantity: number
          return_request_id: string
        }
        Insert: {
          condition_note?: string | null
          id?: never
          order_item_id: number
          quantity: number
          received_quantity?: number
          requested_colour?: string | null
          requested_size?: string | null
          restocked_quantity?: number
          return_request_id: string
        }
        Update: {
          condition_note?: string | null
          id?: never
          order_item_id?: number
          quantity?: number
          received_quantity?: number
          requested_colour?: string | null
          requested_size?: string | null
          restocked_quantity?: number
          return_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_request_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_request_items_return_request_id_fkey"
            columns: ["return_request_id"]
            isOneToOne: false
            referencedRelation: "return_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      return_requests: {
        Row: {
          completed_at: string | null
          customer_note: string | null
          evidence_paths: string[]
          id: string
          order_id: string
          reason_code: string
          received_at: string | null
          refund_amount_minor: number
          refund_completed_at: string | null
          refund_method:
            | Database["public"]["Enums"]["return_refund_method"]
            | null
          refund_reference: string | null
          request_type: Database["public"]["Enums"]["return_request_type"]
          requested_at: string
          resolution: Database["public"]["Enums"]["return_resolution"] | null
          return_number: string
          reviewed_at: string | null
          staff_note: string | null
          status: Database["public"]["Enums"]["return_request_status"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          completed_at?: string | null
          customer_note?: string | null
          evidence_paths?: string[]
          id?: string
          order_id: string
          reason_code: string
          received_at?: string | null
          refund_amount_minor?: number
          refund_completed_at?: string | null
          refund_method?:
            | Database["public"]["Enums"]["return_refund_method"]
            | null
          refund_reference?: string | null
          request_type: Database["public"]["Enums"]["return_request_type"]
          requested_at?: string
          resolution?: Database["public"]["Enums"]["return_resolution"] | null
          return_number: string
          reviewed_at?: string | null
          staff_note?: string | null
          status?: Database["public"]["Enums"]["return_request_status"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          completed_at?: string | null
          customer_note?: string | null
          evidence_paths?: string[]
          id?: string
          order_id?: string
          reason_code?: string
          received_at?: string | null
          refund_amount_minor?: number
          refund_completed_at?: string | null
          refund_method?:
            | Database["public"]["Enums"]["return_refund_method"]
            | null
          refund_reference?: string | null
          request_type?: Database["public"]["Enums"]["return_request_type"]
          requested_at?: string
          resolution?: Database["public"]["Enums"]["return_resolution"] | null
          return_number?: string
          reviewed_at?: string | null
          staff_note?: string | null
          status?: Database["public"]["Enums"]["return_request_status"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "return_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      return_status_history: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          note: string | null
          return_request_id: string
          status: Database["public"]["Enums"]["return_request_status"]
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          return_request_id: string
          status: Database["public"]["Enums"]["return_request_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          return_request_id?: string
          status?: Database["public"]["Enums"]["return_request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "return_status_history_return_request_id_fkey"
            columns: ["return_request_id"]
            isOneToOne: false
            referencedRelation: "return_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_cities: {
        Row: {
          code: string
          governorate_code: string
          id: number
          is_active: boolean
          name_ar: string
          name_en: string
          position: number
        }
        Insert: {
          code: string
          governorate_code: string
          id?: never
          is_active?: boolean
          name_ar: string
          name_en: string
          position?: number
        }
        Update: {
          code?: string
          governorate_code?: string
          id?: never
          is_active?: boolean
          name_ar?: string
          name_en?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "shipping_cities_governorate_code_fkey"
            columns: ["governorate_code"]
            isOneToOne: false
            referencedRelation: "shipping_governorates"
            referencedColumns: ["code"]
          },
        ]
      }
      shipping_governorates: {
        Row: {
          code: string
          is_active: boolean
          name_ar: string
          name_en: string
          position: number
          zone_id: number
        }
        Insert: {
          code: string
          is_active?: boolean
          name_ar: string
          name_en: string
          position?: number
          zone_id: number
        }
        Update: {
          code?: string
          is_active?: boolean
          name_ar?: string
          name_en?: string
          position?: number
          zone_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "shipping_governorates_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "shipping_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_zones: {
        Row: {
          cod_enabled: boolean
          cod_surcharge_minor: number
          code: string
          created_at: string
          delivery_max_days: number
          delivery_min_days: number
          free_shipping_threshold_minor: number | null
          id: number
          is_active: boolean
          name_ar: string
          name_en: string
          position: number
          shipping_fee_minor: number
          updated_at: string
        }
        Insert: {
          cod_enabled?: boolean
          cod_surcharge_minor?: number
          code: string
          created_at?: string
          delivery_max_days: number
          delivery_min_days: number
          free_shipping_threshold_minor?: number | null
          id?: never
          is_active?: boolean
          name_ar: string
          name_en: string
          position?: number
          shipping_fee_minor: number
          updated_at?: string
        }
        Update: {
          cod_enabled?: boolean
          cod_surcharge_minor?: number
          code?: string
          created_at?: string
          delivery_max_days?: number
          delivery_min_days?: number
          free_shipping_threshold_minor?: number | null
          id?: never
          is_active?: boolean
          name_ar?: string
          name_en?: string
          position?: number
          shipping_fee_minor?: number
          updated_at?: string
        }
        Relationships: []
      }
      size_chart_entries: {
        Row: {
          shoulder_cm: number | null
          chest_cm: number | null
          waist_cm: number | null
          hip_cm: number | null
          thigh_cm: number | null
          sleeve_cm: number | null
          pants_length_cm: number | null
          weight_min_kg: number | null
          weight_max_kg: number | null
          is_estimated: boolean
          weight_estimated: boolean
          category: string
          chest_max_cm: number | null
          chest_min_cm: number | null
          created_at: string
          garment_length_cm: number | null
          hip_max_cm: number | null
          hip_min_cm: number | null
          id: string
          inseam_cm: number | null
          note_ar: string | null
          note_en: string | null
          product_id: number | null
          size: string
          sort_order: number
          updated_at: string
          waist_max_cm: number | null
          waist_min_cm: number | null
        }
        Insert: {
          shoulder_cm?: number | null
          chest_cm?: number | null
          waist_cm?: number | null
          hip_cm?: number | null
          thigh_cm?: number | null
          sleeve_cm?: number | null
          pants_length_cm?: number | null
          weight_min_kg?: number | null
          weight_max_kg?: number | null
          is_estimated?: boolean
          weight_estimated?: boolean
          category: string
          chest_max_cm?: number | null
          chest_min_cm?: number | null
          created_at?: string
          garment_length_cm?: number | null
          hip_max_cm?: number | null
          hip_min_cm?: number | null
          id?: string
          inseam_cm?: number | null
          note_ar?: string | null
          note_en?: string | null
          product_id?: number | null
          size: string
          sort_order?: number
          updated_at?: string
          waist_max_cm?: number | null
          waist_min_cm?: number | null
        }
        Update: {
          shoulder_cm?: number | null
          chest_cm?: number | null
          waist_cm?: number | null
          hip_cm?: number | null
          thigh_cm?: number | null
          sleeve_cm?: number | null
          pants_length_cm?: number | null
          weight_min_kg?: number | null
          weight_max_kg?: number | null
          is_estimated?: boolean
          weight_estimated?: boolean
          category?: string
          chest_max_cm?: number | null
          chest_min_cm?: number | null
          created_at?: string
          garment_length_cm?: number | null
          hip_max_cm?: number | null
          hip_min_cm?: number | null
          id?: string
          inseam_cm?: number | null
          note_ar?: string | null
          note_en?: string | null
          product_id?: number | null
          size?: string
          sort_order?: number
          updated_at?: string
          waist_max_cm?: number | null
          waist_min_cm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "size_chart_entries_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_subscriptions: {
        Row: {
          created_at: string
          email: string
          id: string
          locale: string
          notified_at: string | null
          product_id: number
          status: Database["public"]["Enums"]["stock_subscription_status"]
          unsubscribe_token_hash: string
          updated_at: string
          user_id: string | null
          variant_id: number | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          locale?: string
          notified_at?: string | null
          product_id: number
          status?: Database["public"]["Enums"]["stock_subscription_status"]
          unsubscribe_token_hash: string
          updated_at?: string
          user_id?: string | null
          variant_id?: number | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          locale?: string
          notified_at?: string | null
          product_id?: number
          status?: Database["public"]["Enums"]["stock_subscription_status"]
          unsubscribe_token_hash?: string
          updated_at?: string
          user_id?: string | null
          variant_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_subscriptions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_subscriptions_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          granted_at: string
          granted_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          granted_at?: string
          granted_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          created_at: string
          id: number
          product_id: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: never
          product_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          product_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      product_review_summaries: {
        Row: {
          average_rating: number | null
          product_id: number | null
          review_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      best_seller_ranks: { Args: never; Returns: { product_id: number; rank: number }[] }
      order_came_back: { Args: { p_order_id: string; p_reason: string; p_note?: string }; Returns: undefined }
      inspect_returned: { Args: { p_id: number; p_good: number; p_bad: number; p_problem?: string; p_note?: string }; Returns: undefined }
      fix_returned: { Args: { p_id: number }; Returns: undefined }
      workshop_board: { Args: never; Returns: Json }
      workshop_use_stock: { Args: { p_variant_id: number; p_source?: string; p_ref?: string }; Returns: number }
      workshop_made: { Args: { p_variant_id: number; p_quantity: number; p_source?: string; p_ref?: string; p_paid_minor?: number; p_account?: Database["public"]["Enums"]["money_account"]; p_seen_needed?: number; p_work?: Json }; Returns: Json }
      workshop_options: { Args: { p_variants?: number[] }; Returns: Json }
      workshop_job: { Args: { p_source: string; p_ref: string }; Returns: Json }
      workshop_summaries: { Args: { p_orders?: string[]; p_sales?: number[] }; Returns: Json }
      workshop_team: { Args: { p_from: string; p_to: string }; Returns: Json }
      workshop_worker: { Args: { p_id: number; p_from: string; p_to: string }; Returns: Json }
      workshop_log: { Args: { p_from: string; p_to: string; p_worker?: number; p_unpriced?: boolean; p_limit?: number; p_offset?: number }; Returns: Json }
      workshop_prices: { Args: never; Returns: Json }
      workshop_save_worker: { Args: { p_id: number | null; p_name: string; p_phone?: string; p_note?: string; p_active?: boolean }; Returns: number }
      workshop_save_job: { Args: { p_id: number | null; p_name_ar: string; p_name_en: string; p_rate: number; p_active?: boolean }; Returns: undefined }
      workshop_save_rate: { Args: { p_job: number; p_rate?: number; p_worker?: number; p_product?: number }; Returns: undefined }
      workshop_assign: { Args: { p_source: string; p_ref: string; p_variant_id: number | null; p_worker: number; p_job: number; p_quantity: number; p_rate?: number; p_note?: string; p_key?: string }; Returns: undefined }
      workshop_add_entry: { Args: { p_worker: number; p_kind: string; p_done_on: string; p_job?: number; p_variant_id?: number; p_quantity?: number; p_rate?: number; p_note?: string; p_key?: string }; Returns: undefined }
      workshop_edit_work: { Args: { p_id: number; p_quantity: number; p_rate: number }; Returns: undefined }
      workshop_remove_work: { Args: { p_id: number }; Returns: undefined }
      workshop_delete_job: { Args: { p_id: number }; Returns: undefined }
      workshop_price_unpriced: { Args: never; Returns: number }
      workshop_pay: { Args: { p_worker: number; p_amount: number; p_account: Database["public"]["Enums"]["money_account"]; p_date: string; p_note?: string; p_key?: string }; Returns: undefined }
      save_shop_settings: { Args: { p_made_to_order: boolean; p_days_min: number; p_days_max: number }; Returns: undefined }
      save_cod_without_deposit: { Args: { p_enabled: boolean }; Returns: undefined }
      save_pay_full_discount: { Args: { p_enabled: boolean; p_percent_bp: number; p_starts_local?: string; p_ends_local?: string }; Returns: undefined }
      money_report: { Args: { p_from: string; p_to: string }; Returns: Json }
      money_sales_list: { Args: { p_from: string; p_to: string; p_view?: string; p_limit?: number; p_offset?: number }; Returns: Json }
      money_ledger: { Args: { p_from: string; p_to: string; p_account?: Database["public"]["Enums"]["money_account"]; p_limit?: number; p_offset?: number }; Returns: Json }
      money_lookups: { Args: never; Returns: Json }
      money_save_sale: { Args: { p_id: number; p: Json }; Returns: number }
      money_set_sale_status: { Args: { p_id: number; p_status: string; p_date: string; p_return_fee?: number; p_refunded?: number; p_refund_account?: Database["public"]["Enums"]["money_account"]; p_reason?: string }; Returns: undefined }
      money_stock_options: { Args: never; Returns: Json }
      money_delete_sale: { Args: { p_id: number }; Returns: undefined }
      money_save_order: { Args: { p_order_id: string; p_cost: number; p_courier: number; p_return_fee?: number; p_refunded?: number; p_refund_account?: Database["public"]["Enums"]["money_account"] }; Returns: undefined }
      money_add_entry: { Args: { p_kind: string; p_date: string; p_account: Database["public"]["Enums"]["money_account"]; p_amount: number; p_to_account?: Database["public"]["Enums"]["money_account"]; p_category?: number; p_partner?: number; p_note?: string }; Returns: undefined }
      money_void_entry: { Args: { p_id: number }; Returns: undefined }
      money_save_partner: { Args: { p_id: number; p_name: string; p_share_bps: number; p_active?: boolean }; Returns: undefined }
      money_save_category: { Args: { p_id: number; p_name_ar: string; p_name_en: string; p_active?: boolean }; Returns: undefined }
      money_set_start_date: { Args: { p_date: string }; Returns: undefined }
      money_return_report: { Args: { p_from: string; p_to: string; p_limit?: number; p_offset?: number }; Returns: Json }
      money_returns_for: { Args: { p_orders: string[]; p_sales: number[] }; Returns: Json }
      money_return_item_list: { Args: never; Returns: Json }
      money_save_return_item: { Args: { p_id: number; p_name_ar: string; p_name_en: string; p_amount: number; p_paid_to_courier: boolean }; Returns: undefined }
      money_delete_return_item: { Args: { p_id: number }; Returns: undefined }
      money_save_product_costs: { Args: { p_costs: Json }; Returns: number }
      order_return_context: { Args: { p_orders: string[] }; Returns: Json }
      order_record_return: {
        Args: {
          p_order_id: string
          p_items?: Json
          p_reason?: string
          p_note?: string
          p_money?: string
          p_refund?: number
          p_account?: Database["public"]["Enums"]["money_account"]
          p_courier?: number
          p_seen_refunded?: number
          p_seen_courier?: number
        }
        Returns: Json
      }
      admin_update_order_seen: {
        Args: {
          p_seen: string
          p_order_id: string
          p_status: Database["public"]["Enums"]["order_status"]
          p_payment_status: Database["public"]["Enums"]["payment_status"]
          p_note?: string
          p_shipment_number?: string
          p_courier?: string
          p_tracking_url?: string
          p_proof_status?: string
        }
        Returns: undefined
      }
      super_admin_list_users: {
        Args: { p_query?: string; p_page?: number }
        Returns: Json
      }
      super_admin_change_role: {
        Args: { p_user_id: string; p_role: Database["public"]["Enums"]["app_role"]; p_enabled: boolean }
        Returns: Json
      }
      admin_adjust_inventory: {
        Args: { p_new_on_hand: number; p_reason: string; p_variant_id: number }
        Returns: undefined
      }
      admin_analytics_summary: { Args: { p_days?: number }; Returns: Json }
      admin_create_product: {
        Args: {
          p_base_price_minor: number
          p_category_id: number
          p_color_ar: string
          p_color_code: string
          p_color_en: string
          p_compare_at_price_minor: number
          p_cost_minor: number
          p_description_ar: string
          p_description_en: string
          p_fit: string
          p_gender: string
          p_image_url: string
          p_low_stock_threshold: number
          p_material: string
          p_sizes: string[]
          p_slug: string
          p_status: Database["public"]["Enums"]["product_status"]
          p_stock: number
          p_swatch_hex: string
          p_title_ar: string
          p_title_en: string
        }
        Returns: number
      }
      admin_create_product_with_colours: {
        Args: {
          p_base_price_minor: number
          p_category_id: number
          p_colours: Json
          p_compare_at_price_minor: number
          p_cost_minor: number
          p_description_ar: string
          p_description_en: string
          p_fit: string
          p_gender: string
          p_image_url?: string
          p_images?: Json
          p_low_stock_threshold: number
          p_material: string
          p_sizes: string[]
          p_sleeves?: string[]
          p_slug: string
          p_status: Database["public"]["Enums"]["product_status"]
          p_stock: number
          p_title_ar: string
          p_title_en: string
        }
        Returns: number
      }
      admin_delete_product: { Args: { p_product_id: number }; Returns: boolean }
      admin_moderate_product_review: {
        Args: {
          p_admin_response: string
          p_is_featured: boolean
          p_moderation_note: string
          p_review_id: string
          p_status: Database["public"]["Enums"]["product_review_status"]
        }
        Returns: {
          admin_response: string | null
          body: string
          created_at: string
          fit_feedback: string | null
          id: string
          is_featured: boolean
          is_verified_purchase: boolean
          order_item_id: number
          product_id: number
          published_at: string | null
          purchased_colour: string | null
          purchased_size: string | null
          rating: number
          responded_at: string | null
          responded_by: string | null
          reviewer_locale: string
          reviewer_name: string
          status: Database["public"]["Enums"]["product_review_status"]
          title: string | null
          updated_at: string
          user_id: string
          would_recommend: boolean
        }
        SetofOptions: {
          from: "*"
          to: "product_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_product_status: {
        Args: {
          p_product_id: number
          p_status: Database["public"]["Enums"]["product_status"]
        }
        Returns: undefined
      }
      admin_update_order: {
        Args: {
          p_courier?: string
          p_note?: string
          p_order_id: string
          p_payment_status: Database["public"]["Enums"]["payment_status"]
          p_proof_status?: string
          p_shipment_number?: string
          p_status: Database["public"]["Enums"]["order_status"]
          p_tracking_url?: string
        }
        Returns: undefined
      }
      admin_update_product: {
        Args: {
          p_base_price_minor: number
          p_category_id: number
          p_cod_deposit_minor?: number
          p_colours?: Json
          p_compare_at_price_minor?: number
          p_cost_minor?: number
          p_description_ar: string
          p_description_en: string
          p_fit?: string
          p_gender: string
          p_image_url?: string
          p_images?: Json
          p_material?: string
          p_product_id: number
          p_sizes?: string[]
          p_sleeves?: string[]
          p_slug: string
          p_status: Database["public"]["Enums"]["product_status"]
          p_title_ar: string
          p_title_en: string
        }
        Returns: boolean
      }
      admin_update_return: {
        Args: {
          p_customer_note?: string
          p_internal_note?: string
          p_item_receipts?: Json
          p_refund_amount_minor?: number
          p_refund_method?: Database["public"]["Enums"]["return_refund_method"]
          p_refund_reference?: string
          p_resolution?: Database["public"]["Enums"]["return_resolution"]
          p_return_id: string
          p_status: Database["public"]["Enums"]["return_request_status"]
        }
        Returns: Json
      }
      create_promotional_order: {
        Args: {
          p_order: Json
          p_proof_path?: string
          p_tracking_token_hash: string
          p_user_id: string
          p_verification_token_hash: string
        }
        Returns: Json
      }
      create_verified_order: {
        Args: {
          p_order: Json
          p_proof_path?: string
          p_tracking_token_hash: string
          p_user_id: string
          p_verification_token_hash: string
        }
        Returns: Json
      }
      delete_product_review: {
        Args: { p_review_id: string }
        Returns: undefined
      }
      find_abandoned_cart_candidates: {
        Args: { p_delay_hours: number; p_limit?: number; p_stage: string }
        Returns: Json
      }
      get_product_review_summary: {
        Args: { p_product_id: number }
        Returns: {
          average_rating: number
          five_star_count: number
          four_star_count: number
          one_star_count: number
          recommend_percentage: number
          review_count: number
          runs_large_count: number
          runs_small_count: number
          three_star_count: number
          true_to_size_count: number
          two_star_count: number
        }[]
      }
      get_review_admin_summary: {
        Args: never
        Returns: {
          approved_count: number
          average_rating: number
          pending_count: number
          recent_count: number
          recommend_percentage: number
          rejected_count: number
          total_count: number
        }[]
      }
      preview_discount_code: {
        Args: {
          p_code: string
          p_items: Json
          p_payment_method?: string
          p_phone?: string
        }
        Returns: Json
      }
      process_paymob_callback: {
        Args: {
          p_amount_minor: number
          p_currency: string
          p_event_id: string
          p_external_order_id: string
          p_integration_id: number
          p_order_number: string
          p_payload_digest: string
          p_success: boolean
          p_transaction_id: string
        }
        Returns: Json
      }
      release_expired_order_reservations: { Args: never; Returns: number }
      submit_product_review: {
        Args: {
          p_body: string
          p_fit_feedback: string
          p_locale: string
          p_order_item_id: number
          p_rating: number
          p_title: string
          p_would_recommend: boolean
        }
        Returns: {
          admin_response: string | null
          body: string
          created_at: string
          fit_feedback: string | null
          id: string
          is_featured: boolean
          is_verified_purchase: boolean
          order_item_id: number
          product_id: number
          published_at: string | null
          purchased_colour: string | null
          purchased_size: string | null
          rating: number
          responded_at: string | null
          responded_by: string | null
          reviewer_locale: string
          reviewer_name: string
          status: Database["public"]["Enums"]["product_review_status"]
          title: string | null
          updated_at: string
          user_id: string
          would_recommend: boolean
        }
        SetofOptions: {
          from: "*"
          to: "product_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      subscribe_newsletter: {
        Args: { p_email: string; p_locale?: string }
        Returns: undefined
      }
      sync_customer_cart_and_wishlist: {
        Args: { p_cart?: Json; p_wishlist?: number[] }
        Returns: Json
      }
      track_store_event: {
        Args: {
          p_anonymous_id: string
          p_device_type?: string
          p_event_name: string
          p_locale?: string
          p_metadata?: Json
          p_path: string
          p_product_id?: number
          p_referrer_host?: string
          p_session_id: string
          p_utm_campaign?: string
          p_utm_medium?: string
          p_utm_source?: string
        }
        Returns: undefined
      }
      update_product_review: {
        Args: {
          p_body: string
          p_fit_feedback: string
          p_locale: string
          p_rating: number
          p_review_id: string
          p_title: string
          p_would_recommend: boolean
        }
        Returns: {
          admin_response: string | null
          body: string
          created_at: string
          fit_feedback: string | null
          id: string
          is_featured: boolean
          is_verified_purchase: boolean
          order_item_id: number
          product_id: number
          published_at: string | null
          purchased_colour: string | null
          purchased_size: string | null
          rating: number
          responded_at: string | null
          responded_by: string | null
          reviewer_locale: string
          reviewer_name: string
          status: Database["public"]["Enums"]["product_review_status"]
          title: string | null
          updated_at: string
          user_id: string
          would_recommend: boolean
        }
        SetofOptions: {
          from: "*"
          to: "product_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      money_account: "cash" | "vodafone_cash" | "instapay" | "courier"
      app_role:
        | "customer"
        | "support"
        | "warehouse"
        | "content_editor"
        | "product_manager"
        | "analyst"
        | "admin"
        | "super_admin"
      bundle_status: "draft" | "active" | "archived"
      discount_type: "percentage" | "fixed"
      inventory_alert_status: "open" | "resolved"
      inventory_movement_type:
        | "receipt"
        | "reservation"
        | "release"
        | "sale"
        | "return"
        | "damage"
        | "adjustment"
      order_status:
        | "awaiting_payment"
        | "payment_review"
        | "confirmed"
        | "processing"
        | "ready_to_ship"
        | "shipped"
        | "out_for_delivery"
        | "delivered"
        | "partially_returned"
        | "cancelled"
        | "returned"
      payment_method: "cod" | "vodafone_cash" | "instapay" | "paymob"
      payment_status:
        | "pending"
        | "proof_submitted"
        | "paid"
        | "partially_refunded"
        | "rejected"
        | "failed"
        | "cod_due"
        | "cod_collected"
        | "refunded"
      product_relation_kind: "cross_sell" | "complete_the_look"
      product_review_status: "pending" | "approved" | "rejected"
      product_status: "draft" | "active" | "scheduled" | "archived"
      return_refund_method:
        | "original_payment"
        | "vodafone_cash"
        | "instapay"
        | "bank_transfer"
        | "cash"
      return_request_status:
        | "requested"
        | "reviewing"
        | "approved"
        | "rejected"
        | "received"
        | "completed"
        | "cancelled"
      return_request_type: "return" | "exchange"
      return_resolution: "refund" | "exchange" | "store_credit"
      stock_subscription_status: "active" | "notified" | "unsubscribed"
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
  public: {
    Enums: {
      app_role: [
        "customer",
        "support",
        "warehouse",
        "content_editor",
        "product_manager",
        "analyst",
        "admin",
        "super_admin",
      ],
      bundle_status: ["draft", "active", "archived"],
      discount_type: ["percentage", "fixed"],
      inventory_alert_status: ["open", "resolved"],
      inventory_movement_type: [
        "receipt",
        "reservation",
        "release",
        "sale",
        "return",
        "damage",
        "adjustment",
      ],
      order_status: [
        "awaiting_payment",
        "payment_review",
        "confirmed",
        "processing",
        "ready_to_ship",
        "shipped",
        "out_for_delivery",
        "delivered",
        "partially_returned",
        "cancelled",
        "returned",
      ],
      payment_method: ["cod", "vodafone_cash", "instapay", "paymob"],
      payment_status: [
        "pending",
        "proof_submitted",
        "paid",
        "partially_refunded",
        "rejected",
        "failed",
        "cod_due",
        "cod_collected",
        "refunded",
      ],
      product_relation_kind: ["cross_sell", "complete_the_look"],
      product_review_status: ["pending", "approved", "rejected"],
      product_status: ["draft", "active", "scheduled", "archived"],
      return_refund_method: [
        "original_payment",
        "vodafone_cash",
        "instapay",
        "bank_transfer",
        "cash",
      ],
      return_request_status: [
        "requested",
        "reviewing",
        "approved",
        "rejected",
        "received",
        "completed",
        "cancelled",
      ],
      return_request_type: ["return", "exchange"],
      return_resolution: ["refund", "exchange", "store_credit"],
      stock_subscription_status: ["active", "notified", "unsubscribed"],
    },
  },
} as const
