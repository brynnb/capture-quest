package world

import (
	"capturequest/internal/db"
	"context"
	"fmt"
	"strings"
	"time"
	"unicode"
)

// ValidateNameContext preserves format/filter policy with an owned query context.
func ValidateNameContext(ctx context.Context, database db.ContextDBTX, name string) (bool, string, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if len(name) < 4 || len(name) > 15 {
		return false, "Invalid name format. Names must be 4-15 characters long.", nil
	}
	if !unicode.IsUpper(rune(name[0])) {
		return false, "Invalid name format. Names must start with an uppercase letter.", nil
	}
	for index, char := range name {
		if index > 0 && (!unicode.IsLetter(char) || unicode.IsUpper(char)) {
			return false, "Invalid name format. Names must contain only letters, and only the first letter can be uppercase.", nil
		}
	}
	rows, err := database.QueryContext(ctx, `SELECT word FROM disallowed_words WHERE word<>''`)
	if err != nil {
		return false, "", fmt.Errorf("name filter query: %w", err)
	}
	defer rows.Close()
	lowerName := strings.ToLower(name)
	matched := ""
	for rows.Next() {
		var word string
		if err := rows.Scan(&word); err != nil {
			return false, "", fmt.Errorf("name filter scan: %w", err)
		}
		word = strings.ToLower(strings.TrimSpace(word))
		if word != "" && strings.Contains(lowerName, word) {
			matched = word
		}
	}
	if err := rows.Err(); err != nil {
		return false, "", fmt.Errorf("name filter iteration: %w", err)
	}
	if matched != "" {
		return false, "The name contains a disallowed phrase.", nil
	}
	return true, "", nil
}
