import React, {
  FC,
  useState,
  useEffect,
  useCallback,
  useRef,
  ChangeEvent,
} from 'react'
import { GoogleMap, Marker, useJsApiLoader } from '@react-google-maps/api'
import classNames from 'classnames'
import SvgClose from '../svg/close.svg'
import _ from 'lodash'

interface GLocationData {
  lat?: number
  lng?: number
  address?: string
}

interface GLocationMapProps {
  zoom?: number
  googleApiKey?: string
  placeholder?: string
  defaultLocation?: GLocationData
  onLocation(location: GLocationData): void
}

// 不要每次都传新的，会导致重复加载 JS
const libraries: any[] = ['places']

const GLocationMap: FC<GLocationMapProps> = ({
  placeholder,
  googleApiKey = 'AIzaSyATQ4zpAfhUfxZu6GYrK6IVrWiSxcFzOB8',
  zoom = 16,
  defaultLocation,
  onLocation,
}) => {
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: googleApiKey,
    libraries,
  })

  const lngAndLat: GLocationData = {
    lng: defaultLocation?.lng || 116.397451,
    lat: defaultLocation?.lat || 39.909187,
  }

  // 提取基本值供 useEffect 依赖使用
  const defaultLat = defaultLocation?.lat
  const defaultLng = defaultLocation?.lng
  const defaultAddress = defaultLocation?.address

  const inputRef = useRef<HTMLInputElement>(null)
  const mapRef = useRef<any>(null)
  const debounceSearchRef = useRef<any>(null)
  const isHasDefaultLocationRef = useRef<boolean>(
    !!defaultLocation?.lat && !!defaultLocation.lng,
  )

  const [center, setCenter] = useState<GLocationData>(lngAndLat)
  const [tips, setTips] = useState<any[]>([])
  const [inputFocus, setInputFocus] = useState<boolean>(false)
  const [keywords, setKeywords] = useState<string>(
    defaultLocation?.address || '',
  )
  const [mask, setMask] = useState<boolean>(true)

  useEffect(() => {
    debounceSearchRef.current = _.debounce(searchKeywords, 500)
  }, [])

  useEffect(() => {
    isHasDefaultLocationRef.current =
      !!defaultLocation?.lat && !!defaultLocation.lng
    setCenter(lngAndLat)
    setKeywords(defaultLocation?.address || '')

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        ({ coords: { latitude, longitude } }) => {
          if (!isHasDefaultLocationRef.current) {
            setCenter({
              lng: longitude,
              lat: latitude,
            })
          }
        },
      )
    }
    // 依赖基本值：父组件每次渲染传新对象字面量时，不再重置地图（否则拖动选点会被弹回）
  }, [defaultLat, defaultLng, defaultAddress])

  const onMapLoad = useCallback((map: any) => {
    mapRef.current = map
  }, [])

  const handleCleanKeywords = useCallback(() => {
    setKeywords('')
    setTips([])
  }, [])

  const handleInputBlur = useCallback(() => {
    setInputFocus(false)
  }, [])

  const handleInputFocus = useCallback(() => {
    setInputFocus(true)
    setMask(false)
  }, [])

  const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setKeywords(value)
    debounceSearchRef.current(value)
  }, [])

  const searchKeywords = (keywords: string) => {
    if (!keywords) {
      return
    }
    const service = new (window as any).google.maps.places.PlacesService(
      mapRef.current,
    )
    service.textSearch(
      {
        query: keywords,
      },
      (res: any[], status: string) => {
        if (status === 'OK') {
          setTips(res)
        }
      },
    )
  }

  const handlePlaceChanged = (place: any) => {
    setTips([])
    const location = place.geometry.location.toJSON()
    setCenter(location)
    setKeywords(`${place.name} ${place.formatted_address || place.vicinity}`)
    onLocation({
      ...location,
      address: `${place.name} ${place.formatted_address || place.vicinity}`,
    })
  }

  const handleMapDragEng = () => {
    if (mapRef.current) {
      const center = mapRef.current.getCenter()
      // 转纯对象，避免 LatLng 实例与普通对象混用
      setCenter(center.toJSON())
    }
  }

  const confirmApi = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const geocoder = new (window as any).google.maps.Geocoder()
    // 「确定定位」必须回传坐标给父组件：逆地理成功回传 formatted_address，
    // 失败或超时也要回传坐标，address 回退输入框当前文本
    let replied = false
    const reply = (address: string) => {
      if (replied) {
        return
      }
      replied = true
      onLocation({ ...center, address })
    }
    const replyTimer = window.setTimeout(() => reply(keywords), 10000)
    geocoder.geocode({ location: center }, (res: any[], status: any) => {
      window.clearTimeout(replyTimer)
      if (status === 'OK' && res.length) {
        setKeywords(res[0].formatted_address)
        reply(res[0].formatted_address)
      } else {
        reply(keywords)
      }
    })
    const service = new (window as any).google.maps.places.PlacesService(
      mapRef.current,
    )
    service.nearbySearch(
      {
        location: center,
        radius: 100,
      },
      (res: any, status: any) => {
        if (status === 'OK') {
          setTips(res)
        }
      },
    )
  }
  const handleMapClick = () => {
    setTips([])
  }

  return (
    <div className='c-g-location-map'>
      <div className='c-g-location-map-input-wrap'>
        <input
          className={classNames('c-g-location-map-input', {
            'c-g-location-map-input-focus': inputFocus,
          })}
          type='text'
          placeholder={placeholder}
          value={keywords}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onChange={handleInputChange}
          ref={inputRef}
        />
        {keywords && keywords.length ? (
          <SvgClose
            onClick={handleCleanKeywords}
            className='c-g-location-map-icon'
          />
        ) : null}
      </div>

      <div className='c-g-location-map-gmap'>
        {isLoaded ? (
          <GoogleMap
            zoom={zoom}
            center={center}
            onClick={handleMapClick}
            mapContainerStyle={{ width: '100%', height: '100%' }}
            onLoad={onMapLoad}
            onDragEnd={handleMapDragEng}
          >
            <Marker position={center} />
          </GoogleMap>
        ) : (
          <div>Map loading...</div>
        )}
      </div>

      {!!tips.length && (
        <ul className='c-g-location-map-result'>
          {_.map(tips, (tip) => {
            return (
              <li
                className='c-g-location-map-result-item'
                key={tip.place_id}
                onClick={() => handlePlaceChanged(tip)}
              >
                <div>{tip.name}</div>
                <div>{tip.formatted_address || tip.vicinity}</div>
              </li>
            )
          })}
        </ul>
      )}

      {mask && isLoaded ? (
        <div className='c-g-location-map-mask' onClick={() => setMask(false)}>
          <div className='c-g-location-map-mask-tip'>
            点击解锁后，可拖动修改
          </div>
        </div>
      ) : null}
      <div className='c-g-location-map-confirm'>
        <button
          className={classNames('c-g-location-map-button', {
            'c-g-location-map-button-disabled': mask && isLoaded,
          })}
          onClick={confirmApi}
          disabled={mask && isLoaded}
        >
          确定定位
        </button>
      </div>
    </div>
  )
}

export default GLocationMap
