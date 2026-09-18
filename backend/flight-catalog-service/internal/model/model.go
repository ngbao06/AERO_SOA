package model

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"time"
)

// JSONB is a helper type so GORM can read/write PostgreSQL JSONB columns.
type JSONB map[string]any

func (j JSONB) Value() (driver.Value, error) {
	if j == nil {
		return nil, nil
	}
	b, err := json.Marshal(j)
	return string(b), err
}

func (j *JSONB) Scan(value any) error {
	if value == nil {
		*j = nil
		return nil
	}
	switch v := value.(type) {
	case []byte:
		return json.Unmarshal(v, j)
	case string:
		return json.Unmarshal([]byte(v), j)
	}
	return fmt.Errorf("JSONB: unsupported type %T", value)
}

// Airport maps to the airports table.
type Airport struct {
	ID        string     `gorm:"primaryKey;type:uuid;default:gen_random_uuid()" json:"id"`
	IataCode  string     `gorm:"column:iata_code;size:3;not null"               json:"iataCode"`
	IcaoCode  string     `gorm:"column:icao_code;size:4;not null"               json:"icaoCode"`
	Name      string     `gorm:"not null"                                        json:"name"`
	City      string     `gorm:"not null"                                        json:"city"`
	Country   string     `gorm:"not null"                                        json:"country"`
	Timezone  string     `gorm:"not null"                                        json:"timezone"`
	Status    string     `gorm:"not null;default:ACTIVE"                        json:"status"`
	CreatedAt time.Time  `json:"createdAt"`
	UpdatedAt time.Time  `json:"updatedAt"`
	DeletedAt *time.Time `gorm:"index"                                           json:"deletedAt,omitempty"`
}

// Airline maps to the airlines table.
type Airline struct {
	ID        string     `gorm:"primaryKey;type:uuid;default:gen_random_uuid()" json:"id"`
	Code      string     `gorm:"not null"                                        json:"code"`
	Name      string     `gorm:"not null"                                        json:"name"`
	Country   string     `gorm:"not null"                                        json:"country"`
	Status    string     `gorm:"not null;default:ACTIVE"                        json:"status"`
	CreatedAt time.Time  `json:"createdAt"`
	UpdatedAt time.Time  `json:"updatedAt"`
	DeletedAt *time.Time `gorm:"index"                                           json:"deletedAt,omitempty"`
}

// Plane maps to the planes table.
type Plane struct {
	ID               string     `gorm:"primaryKey;type:uuid;default:gen_random_uuid()" json:"id"`
	AirlineID        string     `gorm:"column:airline_id;type:uuid;not null"           json:"airlineId"`
	RegistrationCode string     `gorm:"column:registration_code;not null"              json:"registrationCode"`
	MaxSeats         int        `gorm:"column:max_seats;not null"                      json:"maxSeats"`
	CabinLayout      JSONB      `gorm:"column:cabin_layout;type:jsonb;not null"        json:"cabinLayout"`
	Status           string     `gorm:"not null;default:ACTIVE"                        json:"status"`
	CreatedAt        time.Time  `json:"createdAt"`
	UpdatedAt        time.Time  `json:"updatedAt"`
	DeletedAt        *time.Time `gorm:"index"                                           json:"deletedAt,omitempty"`
}

// NOTE: [Tuần 3 - Flight Domain] Bỏ comment struct Flight khi triển khai chức năng quản trị chuyến bay
/*
type Flight struct {
	ID                 string     `gorm:"primaryKey;type:uuid;default:gen_random_uuid()" json:"id"`
	FlightNumber       string     `gorm:"column:flight_number;size:10;not null"          json:"flightNumber"`
	AirlineID          string     `gorm:"column:airline_id;type:uuid;not null"           json:"airlineId"`
	Airline            *Airline   `gorm:"foreignKey:AirlineID"                            json:"airline,omitempty"`
	PlaneID            string     `gorm:"column:plane_id;type:uuid;not null"             json:"planeId"`
	Plane              *Plane     `gorm:"foreignKey:PlaneID"                              json:"plane,omitempty"`
	DepartureAirportID string     `gorm:"column:departure_airport_id;type:uuid;not null" json:"departureAirportId"`
	DepartureAirport   *Airport   `gorm:"foreignKey:DepartureAirportID"                  json:"departureAirport,omitempty"`
	ArrivalAirportID   string     `gorm:"column:arrival_airport_id;type:uuid;not null"   json:"arrivalAirportId"`
	ArrivalAirport     *Airport   `gorm:"foreignKey:ArrivalAirportID"                    json:"arrivalAirport,omitempty"`
	DepartureTime      time.Time  `gorm:"column:departure_time;not null"                 json:"departureTime"`
	ArrivalTime        time.Time  `gorm:"column:arrival_time;not null"                   json:"arrivalTime"`
	Status             string     `gorm:"column:status;not null;default:SCHEDULED"       json:"status"`
	BasePriceEconomy   float64    `gorm:"column:base_price_economy;type:numeric(12,2);not null" json:"basePriceEconomy"`
	BasePriceBusiness  float64    `gorm:"column:base_price_business;type:numeric(12,2);not null" json:"basePriceBusiness"`
	CreatedAt          time.Time  `json:"createdAt"`
	UpdatedAt          time.Time  `json:"updatedAt"`
	DeletedAt          *time.Time `gorm:"index"                                          json:"deletedAt,omitempty"`
}
*/
