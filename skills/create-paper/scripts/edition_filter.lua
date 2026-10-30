-- edition_filter.lua: mark the structure of a create-paper edition for build_edition.py.
--
-- Runs after --citeproc, so citations are already text. It renders nothing itself: it leaves HTML comment
-- markers that the build turns into edition markup with layout.py and exhibits.py, so that markup has one
-- author. The reader runs with raw HTML off, so a paper cannot write a marker of its own.
--
--   <!--sec:{json}-->                        a level-1 heading: {"id", "heading", "unnumbered"}
--   <!--exhibit:ID-->                        a  ::: {.exhibit #ID} :::  block, drawn from exhibits/ID.json
--   <!--sn-->BODY[<!--sn-meta-->META]<!--/sn-->  a footnote, to become a margin note; [text]{.meta} is its META
--   <!--xref:ID-->                           an empty link [](#ID), to become "Figure 3", "Table 1" or "Section II"
--
-- It refuses tables and images in the running text: in an edition, a table or a picture of data is an
-- exhibit, with a claim, data, units, a source line and a status.

local ID = "^[%w][%w_-]*$"

local function marker(text)
  -- an HTML comment cannot contain "--"; JSON can spell it "--"
  return text:gsub("%-%-", "-\\u002d")
end

function Note(el)
  local meta = {}
  local content = el.content:walk({
    Span = function(span)
      if span.classes:includes("meta") then
        meta = span.content
        return {}
      end
    end,
  })
  local out = pandoc.List({pandoc.RawInline("html", "<!--sn-->")})
  out:extend(pandoc.utils.blocks_to_inlines(content, {pandoc.LineBreak()}))
  if #meta > 0 then
    out:insert(pandoc.RawInline("html", "<!--sn-meta-->"))
    out:extend(meta)
  end
  out:insert(pandoc.RawInline("html", "<!--/sn-->"))
  return out
end

function Link(el)
  if #el.content == 0 and el.target:sub(1, 1) == "#" then
    local id = el.target:sub(2)
    if not id:match(ID) then
      error("cross-reference [](" .. el.target .. "): not a valid id")
    end
    return pandoc.RawInline("html", "<!--xref:" .. id .. "-->")
  end
end

function Image(el)
  error("an image in the text (" .. el.src .. "): pictures of data are exhibits; write an exhibit spec")
end

function Table(el)
  local cap = pandoc.utils.stringify(el.caption.long or {})
  error("a table in the text" .. (cap ~= "" and (" (" .. cap .. ")") or "") ..
        ": tables are exhibits; write a table spec in exhibits/ and place it with ::: {.exhibit #id} :::")
end

function Div(el)
  if not el.classes:includes("exhibit") then
    return nil
  end
  if not el.identifier:match(ID) then
    error("an exhibit block needs an id: ::: {.exhibit #ex-name} :::")
  end
  if #el.content > 0 then
    error("exhibit " .. el.identifier .. ": the block stays empty; its title, claim and notes live in exhibits/" ..
          el.identifier .. ".json")
  end
  return pandoc.RawBlock("html", "<!--exhibit:" .. el.identifier .. "-->")
end

function Header(el)
  if el.level > 1 then
    el.level = math.min(el.level + 1, 6)   -- the paper's sections are h2, so its subsections start at h3
    return el
  end
  if not el.identifier:match(ID) then
    error("section '" .. pandoc.utils.stringify(el.content) .. "' needs an id")
  end
  local info = pandoc.json.encode({
    id = el.identifier,
    heading = pandoc.utils.stringify(el.content),
    unnumbered = el.classes:includes("unnumbered"),
  })
  return pandoc.RawBlock("html", "<!--sec:" .. marker(info) .. "-->")
end
