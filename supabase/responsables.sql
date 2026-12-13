-- Responsables (jefes) de zona. Pegalo en SQL Editor → Run, después de schema.sql.
-- Todos quedan en "Nodo 1". Los del Nodo 2 y las zonas de los sábados se completan desde la app: Más → Responsables y zonas.
insert into public.responsables(nombre, tel, zonas) values
 ('FELIX', '11 5720-6237', array['caballito', 'almagro', 'villa crespo', 'palermo', 'recoleta']),
 ('FRANK', '11 2369-9156', array['flores', 'liniers', 'floresta', 'gral. mitre', 'mataderos', 'lugano', 'velez', 'devoto', 'villa luro', 'versalles', 'monte castro', 'villa del parque', 'santa rita', 'soldati', 'parque avellaneda']),
 ('MATIAS CABA', '11 6619-7194', array['barracas', 'la boca', 'san cristobal', 'constitucion', 'san telmo', 'balvanera', 'monserrat', 'puerto madero', 'san nicolas', 'retiro']),
 ('MAURO', '11 3186-1852', array['chacarita', 'colegiales', 'belgrano', 'nunez', 'saavedra', 'coghlan']),
 ('NINJA FLEX (MAURO)', '11 2159-1741', array['paternal', 'ortuzar', 'parque chas', 'agronomia', 'pueyrredon', 'villa urquiza']),
 ('PIER', '11 3362-4059', array['pompeya', 'parque chacabuco', 'boedo', 'patricios']),
 ('NESTOR', '11 6890-2990', array['avellaneda', 'wilde', 'dominico', 'sarandi', 'dock sud', 'pineyro', 'glew', 'longchamps', 'burzaco', 'villa san luis', 'san vicente']),
 ('CAMILO', '11 3701-6798', array['lanus', 'lomas de zamora', 'temperley', 'banfield', 'turdera', 'budge']),
 ('GERMAN', '11 5766-1800', array['quilmes', 'bernal', 'berazategui', 'hudson']),
 ('FAVIO', '11 5161-3178', array['florencio varela']),
 ('HELEN / ALEXANDER', '11 2404-1386', array['la plata', 'olmos']),
 ('AGUSTIN Z.NORTE', '11 3458-1279', array['hurlingham', 'tesei', 'jose clemente paz', 'villa de mayo', 'pablo nogues', 'manuel alberti', 'moron', 'castelar', 'san miguel']),
 ('ERICA', '11 6178-2065', array['haedo', 'merlo', 'marcos paz', 'libertad', 'padua', 'pontevedra']),
 ('SERGIO', '54 9 11 2396-8298', array['ezeiza', 'canuelas', 'tristan suarez', 'spegazzini']),
 ('MATIAS MORENO', '11 2172-4753', array['moreno', 'francisco alvarez']),
 ('LEO LUJAN', '11 2500-3011', array['lujan', 'general rodriguez']),
 ('MANU PILAR', '11 6279-4909', array['pilar']),
 ('ECHANDIA (grupo)', 'ver grupo ECHANDIA', array['escobar', 'tigre', 'garin', 'nordelta', 'benavidez', 'el talar', 'pacheco']),
 ('MATIAS SAN MARTIN', '54 9 11 2554-2317', array['san martin', 'leon suarez', 'ballester', 'loma hermosa']),
 ('ESTEFANIA', '11 6102-5767', array['tres de febrero', 'caseros', 'ciudadela', 'palomar']),
 ('WILLIAM / AXEL', '11 7362-2756', array['olivos', 'vicente lopez', 'villa adelina', 'martelli', 'munro']),
 ('WILBER', '11 5053-9068', array['san isidro', 'martinez']),
 ('NICO SANFER', '11 5105-4800', array['san fernando']),
 ('ADRIAN', '11 6141-0586', array['la matanza', 'ramos mejia', 'lomas del mirador', 'san justo', 'tablada']),
 ('RUBEN', '11 6134-6509', array['isidro casanova', 'virrey del pino', 'laferrere', 'gonzalez catan'])
on conflict (nombre) do update set tel = excluded.tel, zonas = excluded.zonas;


-- zonas de los sábados que figuran en la planilla de contactos (completar el resto desde la app)
update public.responsables set zonas_sabado = array['lomas de zamora','avellaneda','almirante brown','san vicente'] where nombre = 'NESTOR' and zonas_sabado = '{}';
update public.responsables set zonas_sabado = array['lanus','san fernando','san martin','ezeiza','canuelas'] where nombre = 'FELIX' and zonas_sabado = '{}';
update public.responsables set zonas_sabado = array['berazategui'] where nombre = 'FAVIO' and zonas_sabado = '{}';
update public.responsables set zonas_sabado = array['la plata'] where nombre = 'HELEN / ALEXANDER' and zonas_sabado = '{}';
