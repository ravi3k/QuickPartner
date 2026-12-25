-- Home Sathi Launch Seed Data

insert into service_categories (slug, name, description, sort_order, active) values
  ('everyday-care', 'Everyday Care', 'Quick 30 to 60 minute essential household tasks.', 1, true),
  ('kitchen-appliances', 'Kitchen & Appliances', 'Hygienic cleaning and meal prep support.', 2, true),
  ('deep-cleaning', 'Deep & Room Cleaning', 'Thorough room-by-room detailing.', 3, true),
  ('laundry-events', 'Laundry & Events', 'Garment care, hourly help, and gathering resets.', 4, true)
on conflict (slug) do nothing;

insert into service_areas (name, city, pincodes, center_lat, center_lng, radius_km, instant_available, active) values
  ('Indiranagar & Domlur', 'Bengaluru', array['560038', '560071', '560008'], 12.9784, 77.6408, 6.0, true, true),
  ('Koramangala', 'Bengaluru', array['560034', '560095', '560047'], 12.9352, 77.6245, 5.0, true, true),
  ('HSR Layout', 'Bengaluru', array['560102', '560068'], 12.9121, 77.6446, 5.0, true, true),
  ('Whitefield', 'Bengaluru', array['560066', '560037'], 12.9698, 77.7500, 7.0, false, true);

insert into coupons (code, title, discount_type, discount_value, max_discount, min_order_value, active) values
  ('FIRST50', '₹50 off your first Home Sathi visit', 'FLAT', 50, 50, 149, true),
  ('SATHI20', '20% off multi-service bundles', 'PERCENT', 20, 120, 198, true),
  ('FRESH40', '₹40 off Fridge Cleaning', 'FLAT', 40, 40, 190, true)
on conflict (code) do nothing;
