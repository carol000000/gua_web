package main

import (
	"fmt"
	"log"
	"net/http"
)

func handler(w http.ResponseWriter, r *http.Request) {
	fmt.Fprintf(w, "Hello,World")
}
func handleHealthz(w http.ResponseWriter, r *http.Request) {
	fmt.Fprint(w, "ok")
}

func main() {
	http.HandleFunc("/healthz", handleHealthz)
	http.HandleFunc("/api/hello", handler)
	http.HandleFunc("/api/calc", calcHandler)
	log.Fatal(http.ListenAndServe(":8080", nil))
}
