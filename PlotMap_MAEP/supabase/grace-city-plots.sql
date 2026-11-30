-- Grace City (route /grace_city, project_id 6): replace the plot inventory with the 177 plots on the map.
-- Run once in the Supabase SQL Editor (https://supabase.com/dashboard/project/wwdhewxagitayckzuygj/sql).
--
-- What it does, in one transaction:
--   1. Makes sure projects.id 6 is Grace City (stops if id 6 is another project).
--   2. Stops if any booking already exists for project 6, so no customer data is lost.
--   3. Deletes the old project-6 plot rows and inserts the 177 correct ones (status Available, area_sqft 1200 placeholder: the table requires area > 0,
--      same default Create Plots uses; the map shows the geometry's area, not this column).
--   4. Resets the shared map-edits document for grace_city so old label/area edits do not stick.
-- plot_number is the map's inventory ID. Suffixed plan numbers use IDs 174-183:
-- 174 = 4A, 175 = 12A, 176 = 12B, 177 = 12C, 178 = 21A, 179 = 54A, 180 = 62A, 181 = 95A, 182 = 95B, 183 = 134-B.

begin;

do $$
declare v_name text; v_bookings int;
begin
  select name into v_name from public.projects where id = 6;
  if v_name is not null and v_name not ilike '%grace%' then
    raise exception 'projects.id 6 is "%", not Grace City. Nothing was changed.', v_name;
  end if;
  select count(*) into v_bookings from public.bookings where project_id = 6;
  if v_bookings > 0 then
    raise exception 'Project 6 already has % booking(s). Nothing was changed. Move or delete them first.', v_bookings;
  end if;
end $$;

insert into public.projects (id, name, location, description, image, status, price_from, is_active)
overriding system value
values (6, 'Grace City', 'Kallikudi – Chennampatti, Madurai', 'Grace City plot layout (S.No. 123 / 124).', null, 'Selling Now', 0, true)
on conflict (id) do nothing;
select setval(pg_get_serial_sequence('public.projects', 'id'), greatest((select max(id) from public.projects), 6));

delete from public.plots where project_id = 6;

insert into public.plots (project_id, plot_number, area_sqft, status)
select 6, v.plot_number, 1200, 'Available'
from (values
  ('1'), ('2'), ('3'), ('4'), ('5'), ('6'), ('7'), ('8'), ('9'), ('10'), ('11'), ('12'),
  ('13'), ('14'), ('15'), ('16'), ('17'), ('18'), ('19'), ('20'), ('21'), ('22'), ('23'), ('24'),
  ('25'), ('26'), ('27'), ('28'), ('29'), ('30'), ('31'), ('32'), ('33'), ('34'), ('35'), ('36'),
  ('37'), ('38'), ('39'), ('40'), ('41'), ('42'), ('43'), ('44'), ('45'), ('46'), ('47'), ('48'),
  ('49'), ('50'), ('51'), ('52'), ('53'), ('54'), ('55'), ('56'), ('57'), ('58'), ('59'), ('60'),
  ('61'), ('62'), ('63'), ('64'), ('65'), ('66'), ('67'), ('68'), ('69'), ('70'), ('71'), ('72'),
  ('73'), ('74'), ('75'), ('76'), ('77'), ('78'), ('79'), ('80'), ('81'), ('82'), ('83'), ('84'),
  ('85'), ('86'), ('87'), ('88'), ('89'), ('90'), ('91'), ('92'), ('93'), ('94'), ('95'), ('96'),
  ('97'), ('98'), ('99'), ('100'), ('101'), ('102'), ('103'), ('104'), ('105'), ('106'), ('107'), ('108'),
  ('109'), ('110'), ('111'), ('112'), ('113'), ('114'), ('115'), ('116'), ('117'), ('118'), ('119'), ('120'),
  ('121'), ('122'), ('123'), ('124'), ('125'), ('126'), ('127'), ('128'), ('129'), ('134'), ('135'), ('136'),
  ('137'), ('138'), ('139'), ('140'), ('141'), ('142'), ('143'), ('144'), ('145'), ('146'), ('149'), ('150'),
  ('151'), ('152'), ('153'), ('154'), ('155'), ('156'), ('157'), ('158'), ('159'), ('160'), ('161'), ('162'),
  ('163'), ('164'), ('165'), ('166'), ('167'), ('168'), ('169'), ('170'), ('171'), ('172'), ('173'), ('174'),
  ('175'), ('176'), ('177'), ('178'), ('179'), ('180'), ('181'), ('182'), ('183')
) as v(plot_number);

delete from public.map_edits where project_key = 'grace_city';

commit;

-- Check: should return 177.
select count(*) as grace_city_plots from public.plots where project_id = 6;
