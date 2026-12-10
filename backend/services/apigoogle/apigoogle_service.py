# # # # # # # # # # # # # # # # # # # # # # # # # # # # 
#  SERVICIO DEDICADO PARA LA INFORMACIÓN DEL USUARIO  #
# # # # # # # # # # # # # # # # # # # # # # # # # # # # 

from flask import Blueprint, jsonify, Response,  request
import requests
import os
from dotenv import load_dotenv
from google.cloud import translate
import re
from concurrent.futures import ThreadPoolExecutor


# Nombre único para evitar conflictos
apigoogle_blueprint = Blueprint('apigoogle', __name__)

# Cargar el archivo .env
load_dotenv()

# Acceder a la variable de entorno 'GOOGLE_API_KEY'
googleapykey=os.getenv('GOOGLE_API_KEY')

# --- CONFIGURACIÓN SEGURA DE CREDENCIALES GOOGLE CLOUD ---
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(BASE_DIR, '..', '..'))
RUTA_CREDENCIALES = os.path.join(BACKEND_DIR, 'google_service_account.json')

if os.path.exists(RUTA_CREDENCIALES):
    os.environ['GOOGLE_APPLICATION_CREDENTIALS'] = RUTA_CREDENCIALES
else:
    print(f"⚠️ ADVERTENCIA: No se encontró google_service_account.json en {RUTA_CREDENCIALES}")

PROJECT_ID = "prideride"
LOCATION = "global"
PARENT = f"projects/{PROJECT_ID}/locations/{LOCATION}"

# Instanciamos el cliente una única vez al arrancar
translate_client = translate.TranslationServiceClient()

#Busca una localidad según los caracteres que introduzca el usuario
@apigoogle_blueprint.route('/buscar_localidad', methods=['GET'])
def buscar_localidad():
    query = request.args.get('q', '')

    patron_letras = r'^[a-zA-ZáéíóúÁÉÍÓÚñÑ]'
    if len(query) < 3 or not re.match(patron_letras, query):
        return jsonify([]), 200

    url_autocomplete = 'https://places.googleapis.com/v1/places:autocomplete'   
    payload_autocomplete = {
        "input": query,
        "languageCode": "es",
        "includedRegionCodes": ["es"],
        "includedPrimaryTypes": ["(cities)"]
    }
    headers_autocomplete = {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': googleapykey,
        'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat'
    }

    try:        
        response = requests.post(url_autocomplete, json=payload_autocomplete, headers=headers_autocomplete, timeout=3.0)
        response.raise_for_status()  
        data = response.json()  

        suggestions = data.get('suggestions', [])
        if not suggestions:
            return jsonify([]), 200

        # MÚLTIPLES HILOS (PARALELO): Se ejecutan todas las consultas a la vez utilizando la librería estándar de Python
        with ThreadPoolExecutor(max_workers=5) as executor:
            resultados = list(executor.map(lambda item: obtener_detalle_localidad(item, googleapykey), suggestions))

        # Filtrar duplicados y elementos nulos
        localidades = []
        descripciones_vistas = set()

        for res in resultados:
            if res and res['descripcion'] not in descripciones_vistas:
                descripciones_vistas.add(res['descripcion'])
                localidades.append(res)

        return jsonify(localidades), 200
    
    except requests.exceptions.RequestException as e:   
        print(f"Error en Google API Autocomplete: {e.response.text if e.response else e}")     
        return jsonify({'error': str(e)}), 500


def obtener_detalle_localidad(item, api_key):
    """Función individual que se ejecuta en un hilo secundario."""
    prediction = item.get('placePrediction')
    if not prediction or not prediction.get('placeId'):
        return None

    place_id = prediction['placeId']
    structured = prediction.get('structuredFormat', {})
    municipio = structured.get('mainText', {}).get('text', '').strip()
    
    region_limpia = None

    # 1. Intentar extraer del texto secundario del autocompletado
    secundario = structured.get('secondaryText', {})
    secundario_texto = secundario.get('text', '') if isinstance(secundario, dict) else str(secundario)

    if secundario_texto:
        partes = [p.strip() for p in secundario_texto.split(',') if p.strip()]
        partes_filtradas = [p for p in partes if p.lower() not in ['españa', 'spain']]
        if partes_filtradas:
            region_limpia = partes_filtradas[0]
        elif partes:
            # Si solo venía "España", guardamos temporalmente el texto secundario
            region_limpia = partes[0]

    # 2. Si no hay una región clara o es solo "España", intentamos la API de detalles
    if not region_limpia or region_limpia.lower() in ['españa', 'spain']:
        url_details = f'https://places.googleapis.com/v1/places/{place_id}'
        headers_details = {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': api_key,
            'X-Goog-FieldMask': 'addressComponents'
        }
    
        try:
            resp = requests.get(url_details, headers=headers_details, params={'languageCode': 'es'}, timeout=3.5)
            if resp.status_code == 200:
                components = resp.json().get('addressComponents', [])
                provincia = ''
                ccaa = ''

                for comp in components:
                    types = comp.get('types', [])
                    if 'administrative_area_level_2' in types:
                        provincia = comp.get('longText') or comp.get('shortText')
                    elif 'administrative_area_level_1' in types:
                        ccaa = comp.get('longText') or comp.get('shortText')

                if provincia or ccaa:
                    region_limpia = provincia or ccaa
        except Exception as e:
            print(f"Advertencia en detalles de localidad: {e}")
    
    # 3. Limpieza de prefijos y números
    if region_limpia and isinstance(region_limpia, str):
        region_limpia = (region_limpia
                         .replace('Province of ', '')
                         .replace('Provincia de ', '')
                         .replace('Provincia d\'', '')
                         .replace('Provincia d’', '')
                         .strip())
        region_limpia = re.sub(r'\d+', '', region_limpia).strip()
    
    # 4. Fallback de seguridad absoluto (Evita rotundamente el None)
    if not region_limpia or str(region_limpia).lower() in ['none', 'None', '', 'españa', 'spain']:
        region_limpia = secundario_texto if secundario_texto else "España"

    descripcion = f"{municipio}, {region_limpia}" 

    return {
        'descripcion': descripcion,
        'place_id': place_id
    }



   

# Función para detectar el idioma en el que viene el texto de un input #
# Cogemos los datos que vienen del json, concretamente lo que vienen en el campo 'texto'. 
# project_id, client, location y parent --> configuración propia de la API de Google.
# response --> le pasamos los parametros necesarios (idioma_del_texto lo hemos extraido del json)
# del response que devuelve google, lo transformamos en un objeto del que extraemos "idioma" y "confianza"
# lenguage_code y confidence son atributos propios de la API
# devolvemos el resultado que es el objeto que hemos creado (resultado)
@apigoogle_blueprint.route('/detectar_idioma', methods=['POST'])
def detectar_idioma():
    try:
        datos = request.get_json()
        idioma_del_texto = datos.get('texto')

        if not idioma_del_texto:
            return jsonify({"Error": "No se proporcionó texto"}), 400
        
        url = f"https://translation.googleapis.com/language/translate/v2/detect?key={googleapykey}"
        payload = {"q": idioma_del_texto}

        response = requests.post(url, json=payload, timeout=5.0)
        response.raise_for_status()
        data = response.json()
        
        detections = data.get('data', {}).get('detections', [[]])[0]
        if not detections:
            return jsonify({"error": "No se pudo detectar el idioma"}), 500

        resultado = {
            "idioma": detections[0].get('language'),
            "confianza": detections[0].get('confidence', 1.0)
        }
        return jsonify(resultado), 200

    except Exception as e:
        print(f"Error en detectar_idioma: {e}")
        return jsonify({"error": str(e)}), 500


# Función para la traducción dinámica de textos libres (comentarios, detalles viaje, etc) #
# Extraemos el json (objetoRecibido) y de este objeto extraemos los atributos: 
#   texto --> se lo pasamos a textoAtraducir
#   idioma_destino --> se lo pasamos a idioma_destino
#   idioma_origen --> se lo pasamos a idioma_origen
# client --> llama a un servicio propio de la API, y "location", project_id y parent son otros atributos que necesita la API de Google
# response --> Accede a la función translate_text (propia de la API) y con el request le pasamos parametros de configuración, en contents le estamos pasando el texto que hemos
# extraido del json. 
# texto_final  --> el response devuelve un objeto y se accede a la posición 0 de dicho objeto para obtener el atributo translated_text (esto es lo que devolvemos en el return
# pero en un json.)
@apigoogle_blueprint.route('/traducir_texto', methods=['POST'])
def translate_text():
    try:
        objetoRecibido = request.get_json()
        textoATraducir = objetoRecibido.get('texto')
        idioma_destino = objetoRecibido.get('idioma_destino')
        idioma_origen = objetoRecibido.get('idioma_origen') 

        if not textoATraducir or not idioma_destino:
            return jsonify({"error": "Faltan parámetros 'texto' o 'idioma_destino'"}), 400

        if idioma_origen and idioma_origen == idioma_destino:
            return jsonify({'texto_traducido': textoATraducir}), 200

        url = f"https://translation.googleapis.com/language/translate/v2?key={googleapykey}"
        payload = {
            "q": textoATraducir,
            "target": idioma_destino,
            "format": "text"
        }
        if idioma_origen:
            payload["source"] = idioma_origen

        response = requests.post(url, json=payload, timeout=5.0)
        response.raise_for_status()
        data = response.json()

        translations = data.get('data', {}).get('translations', [])
        if not translations:
            return jsonify({"error": "No se pudo traducir el texto"}), 500

        texto_final = translations[0].get('translatedText')

        return jsonify({'texto_traducido': texto_final}), 200

    except Exception as e:
        print(f"Error en traducir_texto: {e}")
        return jsonify({"error": str(e)}), 500
