package main

import (
	"fmt"
	"net/http"
)

func calcHandler(w http.ResponseWriter, r *http.Request) {
	fmt.Fprint(w, "42")
}
