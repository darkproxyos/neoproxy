# NPX-D4 · D — máscara de cara (guía de producción)

## 1. Imprimir primero la probeta (20 min)
`probeta_tolerancias.stl`: comprueba lentes (6 y 6,5 mm con nervios), ventana Δ y ranura de correa.
Si la lente entra floja o no entra, escala la máscara ±0,5 % en X/Y antes de la impresión grande.

## 2. Máscara (Ender 3 V3 Plus)
- Archivo: `mascara_D_impresion.stl` (ya orientado: cara arriba, girado −25°, centrado en la cama).
- PLA o PETG · capa 0,12 mm · 3 paredes · relleno giroide 10 % · soportes de árbol (también dentro de la cavidad), interfaz de 2 capas.
- Estimado: ≈ 11,7 h y ≈ 350 g con soportes (ver `impresion.json`). `mascara_D.stl` es el maestro sin orientar.

## 3. Piezas de resina (Photon Mono 2)
- `lente_ojo_6.5mm_x4.stl`, `lente_ojo_6mm_x2.stl`, `delta_inserto.stl`: resina transparente (o transparente + barniz rojo traslúcido).
- Cúpula hacia arriba, soportes solo en la pestaña.

## 4. Electrónica
- 6 LED rojos de 3 mm (ojos) + 1 LED rojo (o tramo de tira) detrás de la Δ · 7 resistencias de 150 Ω a 5 V · cable 28 AWG.
- Los cables van por los canales internos hasta el bolsillo de la Δ (centro de conexiones) y salen por la oreja izquierda (Ø 4,6 mm).
- Alimentación: power bank USB 5 V en el bolsillo, con interruptor en línea.

## 5. Armado
1. Lentes: desde adentro, a presión (los nervios aprietan 0,26 mm); LED en el hueco de la lente con una gota de silicona.
2. Δ: el inserto entra desde adentro; la pestaña apoya en el bolsillo; LED detrás.
3. Visión: acetato rojo o malla negra de parlante pegada por dentro de cada ventana.
4. Correas: dos elásticos de 20 mm por las ranuras (uno sobre la oreja, otro bajo).
5. Acolchado: goma EVA de 5 mm en frente y pómulos.

## 6. Pintura (ver `renders/zonas_*.png`)
Imprimación gris → base negra → piel carmesí profundo → lavado negro en cavidades → pincel seco rojo claro en las fibras.
Placa: gris metal oscuro + laca brillante; trazas de circuito rellenas de rojo o ámbar. Colmillos: marfil + lavado sepia.
Cables: violeta brillante. Interior: negro mate.

## 7. Calce y seguridad
Hecha sobre la cabeza de referencia del taller con 5 mm de holgura (+ alivio en nariz y pómulos). Visión ≈ 25° vertical:
no usar al conducir, en escaleras ni con multitudes. Ventilación por el cuello y 4 tomas ocultas.

## 8. Exhibición (opcional)
`soporte_exhibicion.stl` (horma de cara + poste + base) y `halo_exhibicion.stl` (canal para hilo EL de 2,3 mm, 2 varillas acrílicas de 3 mm).
