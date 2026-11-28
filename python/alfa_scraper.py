"""
ALFA Bolivia Scraper - Sin Selenium
Scrapea propiedades de ALFA Bolivia usando requests + BeautifulSoup
Similar a c21_scraper_flexible.py y remax_scraper_flexible.py
"""

import json
import time
import requests
from bs4 import BeautifulSoup
from typing import List, Dict, Set
import sys
import os
from datetime import datetime
import re


class AlfaScraper:
    """Scraper para ALFA Bolivia sin Selenium"""

    def __init__(self, start_url: str):
        self.start_url = start_url
        self.properties = []
        self.seen_urls: Set[str] = set()
        self.base_url = "https://alfa.bo"

    # Headers de navegador: evita bloqueos básicos y fuerza respuestas HTML completas
    HEADERS = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-BO,es;q=0.9',
    }

    def extract_properties_from_html(self, html: str) -> List[Dict]:
        """Extrae propiedades de las cards del listado (sitio Astro, 2026).

        Cada card es un <article> con texto "Venta | $ | 250,000 | Título |
        Ciudad, Departamento | 4 hab · 3 baños · 250.00 m²"; los metadatos
        (data-slug / data-title / data-image / data-price) viven en el botón
        de favoritos (button[data-fav-btn]) dentro de la card.
        El formato de salida se mantiene idéntico al del antiguo parseo
        Next.js (codigo/titulo/ubicacion/coordenadas/precio/caracteristicas/
        url/imagen/categoria) para no romper al módulo importador.
        """
        properties = []

        try:
            soup = BeautifulSoup(html, 'lxml')
            botones = soup.find_all('button', attrs={'data-slug': True})

            tipo_inmueble = self.detect_tipo_inmueble(self.start_url)
            tipo_op_default = self.detect_tipo_operacion(self.start_url)

            for boton in botones:
                slug = (boton.get('data-slug') or '').strip()
                if not slug:
                    continue

                prop: Dict = {}
                prop['url'] = f"{self.base_url}/propiedades/{slug}"
                # Código temporal desde el slug; normalizar_codigos() lo ajusta
                # al formato ALF-{codigo}-{webid} usando el patrón de la URL.
                prop['codigo'] = f"ALF-{slug.rsplit('-', 1)[-1]}"
                prop['titulo'] = (boton.get('data-title') or '').strip() or slug.replace('-', ' ').title()
                prop['tipo_inmueble'] = tipo_inmueble
                prop['categoria'] = 'propiedad'

                imagen = (boton.get('data-image') or '').strip()
                if imagen:
                    prop['imagen'] = imagen

                # Texto visible: la card <article> que contiene al botón
                articulo = boton.find_parent('article') or boton
                segmentos = [s.strip() for s in articulo.get_text('|').split('|') if s.strip()]

                # Operación (primera etiqueta Venta/Alquiler/Anticrético de la card)
                for s in segmentos:
                    bajo = s.lower()
                    if bajo == 'venta':
                        prop['tipo_operacion'] = 'venta'
                        break
                    if bajo in ('alquiler', 'anticrético', 'anticretico'):
                        prop['tipo_operacion'] = 'alquiler' if bajo == 'alquiler' else 'anticretico'
                        break
                prop.setdefault('tipo_operacion', tipo_op_default)

                # Precio: atributo data-price + moneda según el símbolo del texto
                precio_raw = (boton.get('data-price') or '').strip()
                if precio_raw:
                    moneda = 'Bs' if re.search(r'\bBs\b', articulo.get_text()) else 'USD'
                    try:
                        valor = float(precio_raw.replace(',', ''))
                        prop['precio'] = f"{valor:,.0f}".replace(',', '.') + f" {moneda}"
                    except ValueError:
                        prop['precio'] = f"{precio_raw} {moneda}"

                # Ubicación: segmento "Ciudad, Departamento". Se toma el primer
                # segmento con coma después del título, excluyendo números
                # (el precio "250,000" también lleva coma) y features. La
                # features se detecta con dígito previo ("\d hab") porque
                # "Cochabamba" contiene la secuencia "hab".
                limpios = [s for s in segmentos if not re.fullmatch(r'[\d.,\s]+', s)]
                idx_titulo = limpios.index(prop['titulo']) if prop['titulo'] in limpios else -1
                for s in limpios[(idx_titulo + 1) if idx_titulo != -1 else 0:]:
                    if ',' in s and not re.search(r'\d\s*hab', s, re.I) and 'm²' not in s.lower():
                        prop['ubicacion'] = s
                        break

                # Características: "4 hab · 3 baños · 250.00 m²"
                caract: Dict = {}
                for s in segmentos:
                    bajo = s.lower()
                    m_hab = re.search(r'(\d+)\s*hab', bajo)
                    m_ban = re.search(r'(\d+)\s*bañ', bajo)
                    m_m2 = re.search(r'([\d.,]+)\s*m²', bajo)
                    if m_hab or m_ban or m_m2:
                        if m_hab:
                            caract['habitaciones'] = f"{m_hab.group(1)} Rec."
                        if m_ban:
                            caract['banos'] = f"{m_ban.group(1)} Baños"
                        if m_m2:
                            caract['area_construccion'] = f"{m_m2.group(1)}m² Construcción"
                        break
                if caract:
                    prop['caracteristicas'] = caract

                properties.append(prop)

        except Exception as e:
            print(f"Error extrayendo propiedades: {e}")

        return properties

    def scrape_all_pages(self, max_pages: int = 25, archivo_parcial: str = None):
        """Extrae todas las propiedades con paginación.

        Si archivo_parcial se indica, guarda el JSON tras CADA página:
        si el proceso se corta (límite de tiempo del servidor), los datos
        scrapeados hasta ese momento no se pierden.
        """
        try:
            print(f"\n{'='*60}")
            print("EXTRAYENDO PROPIEDADES DE ALFA BOLIVIA")
            print(f"{'='*60}\n")

            current_page = 1

            while current_page <= max_pages:
                # Construir URL para la página actual
                if 'page=' in self.start_url:
                    page_url = re.sub(r'page=\d+', f'page={current_page}', self.start_url)
                else:
                    separator = '&' if '?' in self.start_url else '?'
                    page_url = f"{self.start_url}{separator}page={current_page}"

                print(f"--- Página {current_page} ---")
                print(f"URL: {page_url[:80]}...")

                try:
                    response = requests.get(page_url, timeout=30, headers=self.HEADERS)
                    response.raise_for_status()

                    properties = self.extract_properties_from_html(response.text)

                    if not properties:
                        print(f"No se encontraron propiedades en página {current_page}")
                        break

                    print(f"Propiedades encontradas: {len(properties)}")

                    # Filtrar duplicados
                    new_count = 0
                    for prop in properties:
                        unique_key = prop.get('url', '') or prop.get('codigo', '')
                        if unique_key and unique_key not in self.seen_urls:
                            self.seen_urls.add(unique_key)
                            self.properties.append(prop)
                            new_count += 1

                    print(f"Nuevas propiedades: {new_count}")
                    print(f"Total acumulado: {len(self.properties)}")

                    # Guardado incremental: persistir lo acumulado tras cada página
                    if archivo_parcial and self.properties:
                        self.save_to_json(archivo_parcial)

                    if new_count == 0:
                        print("No hay propiedades nuevas. Fin de paginación.")
                        break

                    current_page += 1
                    time.sleep(1)

                except requests.RequestException as e:
                    print(f"Error cargando página {current_page}: {e}")
                    break

            print(f"\n{'='*60}")
            print(f"Propiedades extraídas: {len(self.properties)}")
            print(f"{'='*60}")

            # Ahora extraer coordenadas de cada página individual
            if self.properties:
                print(f"\n{'='*60}")
                print("EXTRAYENDO COORDENADAS DE PÁGINAS INDIVIDUALES")
                print(f"{'='*60}\n")

                self.extract_coordinates_from_individual_pages()

            print(f"\n{'='*60}")
            print(f"Propiedades totales extraídas: {len(self.properties)}")
            print(f"Con coordenadas: {sum(1 for p in self.properties if 'coordenadas' in p)}")
            print(f"{'='*60}")

        except Exception as e:
            print(f"Error durante el scraping: {e}")

    def get_folder_name(self, tipo: str, operacion: str) -> str:
        """Genera el nombre de la carpeta: ALFA/ALF-tipo+operacion(fecha)"""
        fecha = datetime.now().strftime("%Y-%m-%d")
        return f"ALFA/ALF-{tipo}{operacion}({fecha})"

    def detect_tipo_inmueble(self, url: str) -> str:
        """Detecta el tipo de inmueble desde la URL"""
        tipo_inmueble_map = {
            '2': 'casas',
            '1': 'departamentos',
            '3': 'terrenos',
            '4': 'oficinas',
            '5': 'localescomerciales'
        }

        match = re.search(r'tipo_inmueble_id=(\d+)', url)
        if match:
            tipo_id = match.group(1)
            return tipo_inmueble_map.get(tipo_id, 'propiedades')

        return 'propiedades'

    def detect_tipo_operacion(self, url: str) -> str:
        """Detecta el tipo de operación (venta/alquiler/anticretico) desde la URL"""
        operacion_map = {
            '1': 'venta',
            '2': 'alquiler',
            '3': 'anticretico'
        }

        match = re.search(r'tipo_operacion_id=(\d+)', url)
        if match:
            operacion_id = match.group(1)
            return operacion_map.get(operacion_id, 'venta')

        return 'venta'

    def normalizar_codigos(self):
        """Normaliza TODOS los códigos al formato único ALF-{codigo}-{webid}.
        Ej: URL ...-2554-84  ->  ALF-84-2554 (siempre, no solo duplicados)

        El webid es único por propiedad en ALFA, así que el código resultante
        es único globalmente y determinista: la misma URL siempre genera el
        mismo código (ideal para UPDATE en la DB al re-scrapear).

        Fuentes del webid, en orden de preferencia:
          1. La URL (formato ...-{webid}-{codigo})
          2. numero_agencia capturado del HTML de la página individual
          3. Fallback: mantener el código original (con contador si choca)"""
        usados = set()
        pendientes = []
        desde_url = 0
        desde_html = 0

        for prop in self.properties:
            url = prop.get('url', '') or ''
            m = re.search(r'-(\d+)-(\d+)$', url)
            nuevo = None

            if m:
                # Fuente 1: webid en la URL
                nuevo = f"ALF-{m.group(2)}-{m.group(1)}"
                desde_url += 1
            elif prop.get('_numero_agencia') and prop.get('_codigo_interno'):
                # Fuente 2: numero_agencia capturado del HTML
                nuevo = f"ALF-{prop['_codigo_interno']}-{prop['_numero_agencia']}"
                desde_html += 1

            if nuevo:
                # Seguridad anti-colisión (en teoría el webid es único)
                base = nuevo
                n = 1
                while nuevo in usados:
                    n += 1
                    nuevo = f"{base}-{n}"
                prop['codigo'] = nuevo
                usados.add(nuevo)
            else:
                pendientes.append(prop)

            # Limpiar claves temporales
            prop.pop('_numero_agencia', None)
            prop.pop('_codigo_interno', None)

        # Pasada 2: sin ninguna fuente -> mantener código, contador si choca
        for prop in pendientes:
            base = prop.get('codigo') or 'ALF'
            candidato = base
            n = 1
            while candidato in usados:
                n += 1
                candidato = f"{base}-{n}"
            prop['codigo'] = candidato
            usados.add(candidato)

        print(f"\n[OK] Códigos normalizados: {desde_url} desde URL, {desde_html} desde HTML, {len(pendientes)} sin webid")

    def save_to_json(self, filename: str = "alfa_propiedades.json", folder_name: str = None):
        """Guarda los datos en JSON"""
        try:
            if folder_name:
                if not os.path.exists(folder_name):
                    os.makedirs(folder_name)
                    print(f"[OK] Carpeta creada: {folder_name}/")
                filepath = os.path.join(folder_name, filename)
            else:
                filepath = filename

            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(self.properties, f, ensure_ascii=False, indent=2)

            print(f"\n[OK] Datos guardados en: {filepath}")
            print(f"[OK] Total de propiedades únicas: {len(self.properties)}")

        except Exception as e:
            print(f"Error al guardar: {e}")

    def extract_coordinates_from_individual_pages(self):
        """Extrae coordenadas visitando cada página individual"""
        total = len(self.properties)
        coords_found = 0

        for i, prop in enumerate(self.properties, 1):
            prop_url = prop.get('url', '')
            if not prop_url:
                continue

            print(f"[{i}/{total}] {prop_url[:50]}...")

            try:
                response = requests.get(prop_url, timeout=15, headers=self.HEADERS)

                # Buscar coordenadas en el HTML
                coords = self.extract_coordinates_from_html(response.text)
                if coords:
                    prop['coordenadas'] = {
                        'latitud': coords[0],
                        'longitud': coords[1]
                    }
                    coords_found += 1
                    print(f"  [OK] Coordenadas: {coords[0]}, {coords[1]}")
                else:
                    print(f"  [SKIP] Sin coordenadas")

                time.sleep(0.5)  # Pausa corta

            except Exception as e:
                print(f"  [X] Error: {e}")

        print(f"\nCoordenadas extraídas: {coords_found}/{total}")

    def extract_coordinates_from_html(self, html: str) -> tuple:
        """Extrae (lat, lon) del HTML de una página individual.

        Prioriza el JSON-LD (application/ld+json → geo.latitude/longitude)
        que el sitio Astro emite por propiedad; mantiene los fallbacks por
        regex del formato antiguo por si una página no lo traiga."""
        try:
            soup = BeautifulSoup(html, 'lxml')
            for tag in soup.find_all('script', type='application/ld+json'):
                try:
                    data = json.loads(tag.string or '')
                except (ValueError, TypeError):
                    continue
                geo = data.get('geo') or {}
                lat, lon = geo.get('latitude'), geo.get('longitude')
                if lat is not None and lon is not None:
                    try:
                        lat, lon = float(lat), float(lon)
                    except (TypeError, ValueError):
                        continue
                    # Validar que sean coordenadas de Bolivia
                    if -22 < lat < -9 and -70 < lon < -55:
                        return (lat, lon)
        except Exception:
            pass

        try:
            # Pattern flexible para buscar coordenadas en formato escapado de JSON
            # Busca: latitud...-17.34611600 y longitud...-66.19462400
            lat_match = re.search(r'latitud.*?([-0-9]+\.[0-9]+)', html, re.IGNORECASE)
            lon_match = re.search(r'longitud.*?([-0-9]+\.[0-9]+)', html, re.IGNORECASE)

            if lat_match and lon_match:
                try:
                    return (float(lat_match.group(1)), float(lon_match.group(1)))
                except ValueError:
                    pass

            # Alternativa: buscar pares de coordenadas como lat,lon
            coord_match = re.search(r'([-0-9]+\.[0-9]+),\s*([-0-9]+\.[0-9]+)', html)
            if coord_match:
                lat, lon = float(coord_match.group(1)), float(coord_match.group(2))
                # Verificar que sean coordenadas válidas de Bolivia
                if -22 < lat < -9 and -70 < lon < -55:
                    return (lat, lon)

        except Exception:
            pass

        return None


def main():
    """Función principal"""
    print("=" * 60)
    print("ALFA BOLIVIA SCRAPER")
    print("=" * 60)
    print("\nEste scraper extrae propiedades de ALFA Bolivia (sin Selenium)\n")

    if len(sys.argv) > 1:
        url = sys.argv[1]
        print(f"URL recibida: {url}\n")
    else:
        # Solicitar URL al usuario
        print("Ejemplos de URLs:")
        print("  - https://alfa.bo/propiedades?tipo_inmueble_id=2&subtipo_id=1%2C2")
        print("  - https://alfa.bo/propiedades?tipo_inmueble_id=2&departamento_id=1")
        print("  - https://alfa.bo/propiedades?tipo_inmueble_id=3&subtipo_id=3")
        print("\ntipo_inmueble_id: 2=Casa, 3=Departamento, 4=Terreno")
        print("tipo_operacion_id: 1=Venta, 2=Alquiler")
        print("departamento_id: 1=Santa Cruz, 2=Cochabamba, 3=La Paz, etc.\n")

        url = input("URL de ALFA Bolivia [Enter para usar búsqueda por defecto - todas las casas]: ").strip()

        if not url:
            # URL por defecto - todas las casas en venta
            url = "https://alfa.bo/propiedades?tipo_inmueble_id=2&subtipo_id=1%2C2&departamento_id=1%2C2%2C3%2C4%2C5%2C7%2C6%2C8%2C9&page=1"
            print(f"Usando URL por defecto (todas las casas en venta)\n")
        else:
            print(f"URL ingresada: {url}\n")

    # Crear scraper temporal para detectar tipos
    temp_scraper = AlfaScraper(url)

    # Detectar tipo de inmueble y operación
    tipo_inmueble = temp_scraper.detect_tipo_inmueble(url)
    tipo_operacion = temp_scraper.detect_tipo_operacion(url)

    print(f"Detectado: {tipo_inmueble} - {tipo_operacion}")

    # Verificar detección y preguntar si es necesario
    if tipo_inmueble == 'propiedades':
        print("\nNo se pudo detectar el tipo de propiedad automáticamente.")
        tipo_inmueble = input("Ingresa el tipo (casas, departamentos, terrenos, oficinas, localescomerciales): ").strip() or 'propiedades'
        print(f"Tipo establecido: {tipo_inmueble}\n")

    print(f"Configuración final: {tipo_inmueble} - {tipo_operacion}\n")

    # Crear scraper con la URL
    scraper = AlfaScraper(url)

    # Máximo de páginas: argv[2] opcional (el servidor usa un valor acotado);
    # sin argv[2] se analiza hasta 999 páginas o hasta que no haya más propiedades
    max_pages = 999
    if len(sys.argv) > 2:
        try:
            max_pages = max(1, int(sys.argv[2]))
        except ValueError:
            pass

    scraper.scrape_all_pages(
        max_pages=max_pages,
        archivo_parcial="alfa_parcial.json",
    )

    # Normalizar códigos a formato único ALF-{codigo}-{webid} (ej: ALF-84-2554)
    scraper.normalizar_codigos()

    # Crear nombre de carpeta con el tipo detectado
    folder_name = scraper.get_folder_name(tipo_inmueble, tipo_operacion)

    # Nombre del archivo JSON
    filename = f"{tipo_inmueble}_{tipo_operacion}.json"

    # Guardar resultados en la carpeta creada
    if scraper.properties:
        scraper.save_to_json(filename, folder_name)
    else:
        print("\nNo se encontraron propiedades.")


if __name__ == "__main__":
    main()
